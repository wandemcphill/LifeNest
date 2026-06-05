
# Websocket Architecture

Gateway Groups:
- rooms gateway
- livestream gateway
- support gateway
- presence gateway
- moderation gateway

Events:
- join-room
- leave-room
- raise-hand
- anonymous-message
- livestream-chat
- support-thread-update

Scaling:
- Redis adapter
- horizontal websocket scaling
- sticky sessions
