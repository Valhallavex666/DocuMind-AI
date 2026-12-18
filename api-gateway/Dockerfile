FROM node:20-alpine

WORKDIR /app

COPY package.json package-lock.json ./
RUN npm ci --omit=dev

COPY format.js index.js telegram.js server.js ./

EXPOSE 3001

CMD ["npm", "start"]
