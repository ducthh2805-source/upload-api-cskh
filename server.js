// ============================================================
// server.js — Node.js Backend dùng OAuth2 (Danh tính CÁ NHÂN)
// ============================================================
// Thay vì Service Account (robot), server này dùng chính
// Refresh Token của tài khoản Google cá nhân bạn để upload file.
// File tạo ra thuộc về BẠN, dung lượng trừ vào tài khoản Ultra.

require('dotenv').config();
const express = require('express');
const cors = require('cors');
const { google } = require('googleapis');
const path = require('path');
const { Readable } = require('stream');

const app = express();
app.use(cors());

// Tăng giới hạn payload để nhận được ảnh Base64 (~2-3MB sau nén)
app.use(express.json({ limit: '10mb' }));

// Phục vụ giao diện Web Frontend
app.use(express.static(path.join(__dirname, 'public')));

// ID thư mục Google Drive của bạn
const FOLDER_ID = process.env.GOOGLE_DRIVE_FOLDER_ID;

// Tạo OAuth2 Client dùng Refresh Token của tài khoản cá nhân
function getAuthClient() {
  const oauth2Client = new google.auth.OAuth2(
    process.env.GOOGLE_CLIENT_ID,
    process.env.GOOGLE_CLIENT_SECRET
  );
  oauth2Client.setCredentials({
    refresh_token: process.env.GOOGLE_REFRESH_TOKEN
  });
  return oauth2Client;
}

// Kiểm tra cấu hình khi khởi động
function validateConfig() {
  const required = ['GOOGLE_CLIENT_ID', 'GOOGLE_CLIENT_SECRET', 'GOOGLE_REFRESH_TOKEN', 'GOOGLE_DRIVE_FOLDER_ID'];
  const missing = required.filter(key => !process.env[key]);
  if (missing.length > 0) {
    console.error('❌ Thiếu biến môi trường:', missing.join(', '));
    console.error('   Hãy kiểm tra file .env');
    process.exit(1);
  }
}

// API: Nhận ảnh Base64 từ Frontend → Upload lên Google Drive
  app.post('/api/upload', async (req, res) => {
    try {
      const { imageBase64, fileNameHint } = req.body;
  
      if (!imageBase64) {
        return res.status(400).json({ success: false, error: 'Không tìm thấy dữ liệu ảnh' });
      }
  
      // 1. Khởi tạo Drive API với OAuth2
      const auth = getAuthClient();
      const drive = google.drive({ version: 'v3', auth });
  
      // 2. Tách dữ liệu Base64
      const matches = imageBase64.match(/^data:([A-Za-z-+\/]+);base64,(.+)$/);
      if (!matches || matches.length !== 3) {
        return res.status(400).json({ success: false, error: 'Định dạng ảnh không hợp lệ' });
      }
  
      const mimeType = matches[1];
      const imageBuffer = Buffer.from(matches[2], 'base64');
  
      // 3. Tạo file trong thư mục Drive đã chỉ định
      const hintPrefix = fileNameHint ? `${fileNameHint}_` : '';
      const fileMetadata = {
        name: `${hintPrefix}${Date.now()}.jpg`,
        parents: [FOLDER_ID]
      };

    const media = {
      mimeType: mimeType,
      body: Readable.from(imageBuffer)
    };

    const file = await drive.files.create({
      resource: fileMetadata,
      media: media,
      fields: 'id, webViewLink'
    });

    // 4. Cấp quyền xem công khai (để Frontend hiển thị được link ảnh)
    await drive.permissions.create({
      fileId: file.data.id,
      requestBody: {
        role: 'reader',
        type: 'anyone',
      }
    });

    // 5. Trả kết quả
    console.log(`✅ Đã upload: ${file.data.id}`);
    res.json({ success: true, fileUrl: file.data.webViewLink });

  } catch (error) {
    console.error('❌ Lỗi upload:', error.message);
    res.status(500).json({ success: false, error: error.message });
  }
});

// Khởi động server
validateConfig();
const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
  console.log('');
  console.log('🚀 Server đang chạy!');
  console.log(`👉 Giao diện web: http://localhost:${PORT}`);
  console.log(`📁 Ảnh sẽ lưu vào Drive Folder: ${FOLDER_ID}`);
  console.log('');
});
