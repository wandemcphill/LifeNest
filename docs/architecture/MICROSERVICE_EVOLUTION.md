
# Microservice Evolution

Initial:
- NestJS monolith

Later separation:
- livestream service
- replay service
- wallet service
- notification service
- AI moderation service
- analytics service

Communication:
- Redis pub/sub
- BullMQ
- Websocket events
