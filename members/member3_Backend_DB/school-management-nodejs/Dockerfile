# Đóng gói backend Node.js và lược đồ PostgreSQL chuẩn từ thư mục gốc dự án.
# Nhóm HTQLLH / Codex, cập nhật 13/12/2026.
FROM node:22-bookworm-slim

WORKDIR /app

COPY members/member3_Backend_DB/school-management-nodejs/package*.json ./
RUN npm ci --omit=dev

COPY members/member3_Backend_DB/school-management-nodejs/src ./src
COPY members/member3_Backend_DB/school-management-nodejs/server.js ./server.js
COPY database/schema.sql ./database/schema.sql

EXPOSE 8081
ENV PORT=8081
ENV NODE_ENV=production

CMD ["node", "server.js"]
