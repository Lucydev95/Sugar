FROM node:22-bookworm-slim@sha256:c88745c2d38bc82ba20d2bdfdb18423b1d2b8968dbcfc6dbae140044ed14b31e
WORKDIR /opt/sugar
COPY server.js ./
COPY app/room.js app/archive.js app/backups.js app/internet.js app/lang.js app/rally-core app/sugar-link ./app/
RUN chmod 644 server.js app/*.js && chmod 755 app app/rally-core app/sugar-link && mkdir /data && chown node:node /data
USER node
ENV SUGAR_DATA=/data
EXPOSE 47820/tcp
VOLUME ["/data"]
ENTRYPOINT ["node","server.js"]
CMD ["serve"]
