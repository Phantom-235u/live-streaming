FROM node:20-alpine

# Install FFmpeg & required libraries
RUN apk update && apk add --no-cache ffmpeg

WORKDIR /app

COPY package*.json ./
RUN npm install --omit=dev

COPY . .

# Ensure HLS output directory exists
RUN mkdir -p public/hls

EXPOSE 5000 1935

CMD ["node", "server.js"]
