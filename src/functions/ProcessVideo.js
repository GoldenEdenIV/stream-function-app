const { app } = require('@azure/functions');
const { Client } = require('pg');

app.eventGrid('ProcessVideo', {
    handler: async (event, context) => {
        context.log('⚡ [EVENT] Nhận được tín hiệu từ Azure Storage!');

        // 1. Lấy thông tin file video từ sự kiện
        // Trong Model V4, data nằm trực tiếp trong biến event hoặc event.data
        const subject = event.subject || (event.data && event.data.subject);

        if (!subject) {
            context.log('⚠️ Không tìm thấy tên file trong sự kiện.');
            return;
        }

        // subject dạng: /blobServices/default/containers/raw-videos/blobs/ID-VIDEO.mp4
        const fileName = subject.split('/').pop(); // Lấy "ID-VIDEO.mp4"
        const videoId = fileName.split('.')[0];    // Lấy "ID-VIDEO"
        
        // Tạo link streaming (Link trực tiếp đến file)
        const streamingUrl = `https://${process.env.AZURE_STORAGE_ACCOUNT}.blob.core.windows.net/${process.env.AZURE_CONTAINER_RAW}/${fileName}`;

        // 2. Kết nối Database PostgreSQL
        const client = new Client({
            host: process.env.DB_HOST,
            user: process.env.DB_USERNAME,
            password: process.env.DB_PASSWORD,
            database: process.env.DB_NAME,
            port: 5432,
            ssl: { rejectUnauthorized: false }
        });

        try {
            await client.connect();
            
            // Giả lập xử lý (đợi 1 giây)
            await new Promise(r => setTimeout(r, 1000));

            // 3. Update trạng thái PENDING -> READY
            const query = `
                UPDATE video 
                SET status = 'READY', "streamingUrl" = $1 
                WHERE id = $2
            `;
            await client.query(query, [streamingUrl, videoId]);
            
            context.log(`✅ Thành công! Video ${videoId} đã sẵn sàng xem.`);

        } catch (err) {
            context.log.error('❌ Lỗi kết nối DB:', err);
        } finally {
            await client.end();
        }
    }
});