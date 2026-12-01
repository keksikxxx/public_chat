# End-to-End Encrypted Chat System

A complete microservices-based chat application with end-to-end encryption support, built with Node.js, Express, Socket.IO, and PostgreSQL.

## Architecture

This system consists of three independent microservices:

### 1. Auth Service (Port 3001)
- User registration and authentication
- JWT token generation and validation
- Password hashing with bcrypt
- Database: `auth_db` (PostgreSQL)

### 2. User Service (Port 3002)
- User profile management
- Public key storage for E2EE
- User search functionality
- Online status tracking
- Database: `user_db` (PostgreSQL)

### 3. Chat Service (Port 3003)
- Real-time messaging via Socket.IO
- Chat creation (direct and group)
- Message storage with encrypted ciphertexts
- Typing indicators
- Database: `chat_db` (PostgreSQL)

## Database Schema

### Auth Service - `auth_db`
```sql
users (
  id SERIAL PRIMARY KEY,
  username VARCHAR(30) UNIQUE NOT NULL,
  password_hash VARCHAR(255) NOT NULL,
  created_at TIMESTAMP
)
```

### User Service - `user_db`
```sql
users (
  id INTEGER PRIMARY KEY,
  username VARCHAR(30) UNIQUE NOT NULL,
  public_key TEXT,
  online_status BOOLEAN DEFAULT false,
  last_seen TIMESTAMP,
  created_at TIMESTAMP
)
```

### Chat Service - `chat_db`
```sql
chats (
  id SERIAL PRIMARY KEY,
  type VARCHAR(10) CHECK (type IN ('direct', 'group')),
  created_by INTEGER NOT NULL,
  created_at TIMESTAMP
)

chat_members (
  chat_id INTEGER REFERENCES chats(id),
  user_id INTEGER NOT NULL,
  joined_at TIMESTAMP,
  PRIMARY KEY (chat_id, user_id)
)

messages (
  id SERIAL PRIMARY KEY,
  chat_id INTEGER REFERENCES chats(id),
  sender_id INTEGER NOT NULL,
  ciphertexts JSONB NOT NULL,
  created_at TIMESTAMP
)
```

## Folder Structure

```
.
├── auth-service/
│   ├── src/
│   │   ├── config/
│   │   │   └── database.js
│   │   ├── controllers/
│   │   │   └── authController.js
│   │   ├── middleware/
│   │   │   └── auth.js
│   │   ├── models/
│   │   │   └── User.js
│   │   ├── routes/
│   │   │   └── authRoutes.js
│   │   ├── utils/
│   │   │   └── jwt.js
│   │   └── index.js
│   ├── .dockerignore
│   ├── .env.example
│   ├── Dockerfile
│   └── package.json
│
├── user-service/
│   ├── src/
│   │   ├── config/
│   │   │   └── database.js
│   │   ├── controllers/
│   │   │   └── userController.js
│   │   ├── middleware/
│   │   │   └── auth.js
│   │   ├── models/
│   │   │   └── User.js
│   │   ├── routes/
│   │   │   └── userRoutes.js
│   │   └── index.js
│   ├── .dockerignore
│   ├── .env.example
│   ├── Dockerfile
│   └── package.json
│
├── chat-service/
│   ├── src/
│   │   ├── config/
│   │   │   └── database.js
│   │   ├── controllers/
│   │   │   └── chatController.js
│   │   ├── middleware/
│   │   │   └── auth.js
│   │   ├── models/
│   │   │   ├── Chat.js
│   │   │   └── Message.js
│   │   ├── routes/
│   │   │   └── chatRoutes.js
│   │   ├── socket/
│   │   │   └── handlers.js
│   │   ├── utils/
│   │   │   └── auth.js
│   │   └── index.js
│   ├── .dockerignore
│   ├── .env.example
│   ├── Dockerfile
│   └── package.json
│
├── docker-compose.yml
└── README.md
```

## Setup and Installation

### Prerequisites
- Docker and Docker Compose installed
- Node.js 18+ (for local development)

### Running with Docker (Recommended)

1. **Clone the repository and navigate to the project directory**

2. **Start all services:**
   ```bash
   docker-compose up -d
   ```

3. **Check service health:**
   ```bash
   docker-compose ps
   ```

4. **View logs:**
   ```bash
   docker-compose logs -f
   ```

5. **Stop all services:**
   ```bash
   docker-compose down
   ```

6. **Stop and remove volumes (clean slate):**
   ```bash
   docker-compose down -v
   ```

### Running Locally (Development)

1. **Set up PostgreSQL databases:**
   - Create three databases: `auth_db`, `user_db`, `chat_db`
   - Update connection details in each service's `.env` file

2. **For each service (auth-service, user-service, chat-service):**
   ```bash
   cd <service-name>
   cp .env.example .env
   # Edit .env with your configuration
   npm install
   npm run dev
   ```

## API Documentation

### Auth Service (http://localhost:3001)

#### POST `/api/auth/register`
Register a new user.

**Request:**
```json
{
  "username": "alice",
  "password": "securepassword123"
}
```

**Response:**
```json
{
  "message": "User registered successfully",
  "token": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...",
  "user": {
    "id": 1,
    "username": "alice"
  }
}
```

#### POST `/api/auth/login`
Authenticate a user.

**Request:**
```json
{
  "username": "alice",
  "password": "securepassword123"
}
```

**Response:**
```json
{
  "message": "Login successful",
  "token": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...",
  "user": {
    "id": 1,
    "username": "alice"
  }
}
```

#### GET `/api/auth/verify`
Verify JWT token validity.

**Headers:**
```
Authorization: Bearer <token>
```

**Response:**
```json
{
  "valid": true,
  "user": {
    "id": 1,
    "username": "alice"
  }
}
```

### User Service (http://localhost:3002)

All endpoints require `Authorization: Bearer <token>` header.

#### GET `/api/users/profile`
Get current user's profile.

**Response:**
```json
{
  "id": 1,
  "username": "alice",
  "publicKey": "-----BEGIN PUBLIC KEY-----...",
  "onlineStatus": true,
  "lastSeen": "2026-05-04T21:30:00.000Z"
}
```

#### GET `/api/users/profile/:id`
Get another user's profile.

#### PUT `/api/users/public-key`
Update user's public key for E2EE.

**Request:**
```json
{
  "publicKey": "-----BEGIN PUBLIC KEY-----\nMIIBIjANBgkqhkiG9w0BAQEFAAOCAQ8AMIIBCgKCAQEA...\n-----END PUBLIC KEY-----"
}
```

#### GET `/api/users/search?q=alice&limit=20`
Search for users by username.

**Response:**
```json
{
  "users": [
    {
      "id": 1,
      "username": "alice",
      "publicKey": "-----BEGIN PUBLIC KEY-----...",
      "onlineStatus": true,
      "lastSeen": "2026-05-04T21:30:00.000Z"
    }
  ]
}
```

#### POST `/api/users/public-keys`
Get public keys for multiple users (for encrypting messages).

**Request:**
```json
{
  "userIds": [1, 2, 3]
}
```

**Response:**
```json
{
  "publicKeys": {
    "1": {
      "username": "alice",
      "publicKey": "-----BEGIN PUBLIC KEY-----..."
    },
    "2": {
      "username": "bob",
      "publicKey": "-----BEGIN PUBLIC KEY-----..."
    }
  }
}
```

#### PUT `/api/users/status`
Update online status.

**Request:**
```json
{
  "online": true
}
```

### Chat Service (http://localhost:3003)

All REST endpoints require `Authorization: Bearer <token>` header.

#### POST `/api/chats`
Create a new chat.

**Request (Direct Chat):**
```json
{
  "type": "direct",
  "members": [2]
}
```

**Request (Group Chat):**
```json
{
  "type": "group",
  "members": [2, 3, 4]
}
```

**Response:**
```json
{
  "message": "Chat created successfully",
  "chat": {
    "id": 1,
    "type": "direct",
    "createdBy": 1,
    "members": [1, 2],
    "createdAt": "2026-05-04T21:30:00.000Z"
  }
}
```

#### GET `/api/chats`
Get all chats for the current user.

**Response:**
```json
{
  "chats": [
    {
      "id": 1,
      "type": "direct",
      "createdBy": 1,
      "members": [1, 2],
      "lastMessage": {
        "id": 5,
        "senderId": 2,
        "ciphertexts": {
          "1": "encrypted_for_user_1",
          "2": "encrypted_for_user_2"
        },
        "createdAt": "2026-05-04T21:29:00.000Z"
      },
      "createdAt": "2026-05-04T20:00:00.000Z"
    }
  ]
}
```

#### GET `/api/chats/:chatId/messages?limit=50&before=100`
Get messages for a chat (paginated).

**Query Parameters:**
- `limit`: Number of messages to retrieve (default: 50)
- `before`: Get messages before this message ID (for pagination)

**Response:**
```json
{
  "messages": [
    {
      "id": 1,
      "chatId": 1,
      "senderId": 1,
      "ciphertexts": {
        "1": "encrypted_message_for_user_1",
        "2": "encrypted_message_for_user_2"
      },
      "createdAt": "2026-05-04T21:25:00.000Z"
    }
  ]
}
```

## Socket.IO Events (Chat Service)

### Client → Server

#### `connect`
Connect to the Socket.IO server.

**Authentication:**
```javascript
const socket = io('http://localhost:3003', {
  auth: {
    token: 'your-jwt-token'
  }
});
```

#### `join_chat`
Join a chat room to receive messages.

**Emit:**
```javascript
socket.emit('join_chat', { chatId: 1 });
```

#### `leave_chat`
Leave a chat room.

**Emit:**
```javascript
socket.emit('leave_chat', { chatId: 1 });
```

#### `send_message`
Send a message to a chat.

**Emit:**
```javascript
socket.emit('send_message', {
  chatId: 1,
  ciphertexts: {
    "1": "encrypted_for_user_1",
    "2": "encrypted_for_user_2"
  }
});
```

**Note:** The `ciphertexts` object should contain one encrypted version of the message for each chat member, keyed by user ID.

#### `typing_start`
Indicate that the user is typing.

**Emit:**
```javascript
socket.emit('typing_start', { chatId: 1 });
```

#### `typing_stop`
Indicate that the user stopped typing.

**Emit:**
```javascript
socket.emit('typing_stop', { chatId: 1 });
```

### Server → Client

#### `connected`
Confirmation of successful connection.

**Receive:**
```javascript
socket.on('connected', (data) => {
  console.log('Connected as user:', data.userId);
});
```

#### `joined_chat`
Confirmation of joining a chat.

**Receive:**
```javascript
socket.on('joined_chat', (data) => {
  console.log('Joined chat:', data.chatId);
});
```

#### `left_chat`
Confirmation of leaving a chat.

**Receive:**
```javascript
socket.on('left_chat', (data) => {
  console.log('Left chat:', data.chatId);
});
```

#### `new_message`
Receive a new message in a chat.

**Receive:**
```javascript
socket.on('new_message', (message) => {
  console.log('New message:', message);
  // message structure:
  // {
  //   id: 1,
  //   chatId: 1,
  //   senderId: 2,
  //   ciphertexts: { "1": "...", "2": "..." },
  //   createdAt: "2026-05-04T21:30:00.000Z"
  // }
});
```

#### `user_typing`
Another user started typing.

**Receive:**
```javascript
socket.on('user_typing', (data) => {
  console.log(`${data.username} is typing in chat ${data.chatId}`);
});
```

#### `user_stopped_typing`
Another user stopped typing.

**Receive:**
```javascript
socket.on('user_stopped_typing', (data) => {
  console.log(`User ${data.userId} stopped typing in chat ${data.chatId}`);
});
```

#### `error`
Error notification.

**Receive:**
```javascript
socket.on('error', (error) => {
  console.error('Socket error:', error.message);
});
```

## End-to-End Encryption Flow

This backend is designed to work with a React frontend that handles encryption client-side. Here's the typical flow:

### 1. Key Generation (Client-Side)
- Each user generates an RSA key pair on their device
- Public key is sent to the User Service via `PUT /api/users/public-key`
- Private key stays on the client device (never sent to server)

### 2. Sending a Message (Client-Side)
1. Fetch public keys of all chat members: `POST /api/users/public-keys`
2. Encrypt the message with each recipient's public key
3. Create a `ciphertexts` object: `{ "userId1": "encrypted1", "userId2": "encrypted2" }`
4. Send via Socket.IO: `socket.emit('send_message', { chatId, ciphertexts })`

### 3. Receiving a Message (Client-Side)
1. Listen for `new_message` event
2. Extract your ciphertext: `message.ciphertexts[yourUserId]`
3. Decrypt with your private key
4. Display the plaintext message

### 4. Server's Role
- The server **never** sees plaintext messages
- It only stores and routes encrypted ciphertexts
- Each user can only decrypt messages encrypted with their public key

## Security Considerations

### What This System Provides
- End-to-end encryption support (encryption happens client-side)
- Secure password hashing with bcrypt
- JWT-based authentication
- Isolated databases per service
- No external database exposure

### Production Recommendations
1. **Change JWT Secret:** Update `JWT_SECRET` in auth-service to a strong random value
2. **Use HTTPS:** Deploy behind a reverse proxy with SSL/TLS
3. **Database Security:** Use strong passwords, enable SSL for database connections
4. **Rate Limiting:** Add rate limiting middleware to prevent abuse
5. **Input Validation:** Already implemented, but review for your use case
6. **CORS Configuration:** Update `CORS_ORIGIN` to restrict allowed origins
7. **Key Management:** Implement key rotation and backup strategies
8. **Monitoring:** Add logging and monitoring for security events

## Testing the System

### 1. Register Users
```bash
curl -X POST http://localhost:3001/api/auth/register \
  -H "Content-Type: application/json" \
  -d '{"username":"alice","password":"password123"}'

curl -X POST http://localhost:3001/api/auth/register \
  -H "Content-Type: application/json" \
  -d '{"username":"bob","password":"password123"}'
```

### 2. Login and Get Token
```bash
curl -X POST http://localhost:3001/api/auth/login \
  -H "Content-Type: application/json" \
  -d '{"username":"alice","password":"password123"}'
```

### 3. Update Public Key
```bash
curl -X PUT http://localhost:3002/api/users/public-key \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer YOUR_TOKEN" \
  -d '{"publicKey":"-----BEGIN PUBLIC KEY-----\nYOUR_PUBLIC_KEY\n-----END PUBLIC KEY-----"}'
```

### 4. Create a Chat
```bash
curl -X POST http://localhost:3003/api/chats \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer YOUR_TOKEN" \
  -d '{"type":"direct","members":[2]}'
```

### 5. Connect via Socket.IO (JavaScript)
```javascript
const io = require('socket.io-client');

const socket = io('http://localhost:3003', {
  auth: { token: 'YOUR_TOKEN' }
});

socket.on('connected', (data) => {
  console.log('Connected:', data);
  socket.emit('join_chat', { chatId: 1 });
});

socket.on('new_message', (message) => {
  console.log('Message received:', message);
});

socket.emit('send_message', {
  chatId: 1,
  ciphertexts: {
    "1": "encrypted_for_alice",
    "2": "encrypted_for_bob"
  }
});
```

## Troubleshooting

### Services won't start
- Check if ports 3001, 3002, 3003 are available
- Verify Docker is running: `docker ps`
- Check logs: `docker-compose logs <service-name>`

### Database connection errors
- Wait for databases to be healthy: `docker-compose ps`
- Check database credentials in docker-compose.yml
- Restart services: `docker-compose restart`

### Authentication errors
- Verify JWT_SECRET is set correctly
- Check token expiration (default: 7 days)
- Ensure Authorization header format: `Bearer <token>`

### Socket.IO connection issues
- Verify CORS settings in chat-service
- Check that token is passed in auth object
- Ensure chat-service is running: `curl http://localhost:3003/health`

## License

MIT

## Contributing

Contributions are welcome! Please open an issue or submit a pull request.
