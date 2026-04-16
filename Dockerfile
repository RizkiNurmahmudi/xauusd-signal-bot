# Gunakan Node.js versi 18 yang ringan
FROM node:18-alpine

# Buat direktori kerja di dalam container
WORKDIR /app

# Salin file package.json untuk install dependensi
COPY package*.json ./

# Install dependensi (termasuk express, dotenv, dll)
RUN npm install

# Salin semua file bot ke dalam container
COPY . .

# Ekspos port yang diminta oleh Hugging Face
EXPOSE 7860

# Perintah untuk menjalankan bot
CMD ["node", "index.js"]