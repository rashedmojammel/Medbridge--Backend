import { JwtService } from '@nestjs/jwt';
import {
  OnGatewayConnection,
  WebSocketGateway,
  WebSocketServer,
} from '@nestjs/websockets';
import { Server, Socket } from 'socket.io';

/**
 * In-app notification delivery.
 *
 * This reuses the platform's existing Socket.IO server (it is a namespace, not
 * a second HTTP/WebSocket server). Each authenticated socket joins a private
 * per-user room; notifications are only ever emitted to that room, so a client
 * can never subscribe to another user's stream by guessing an id.
 *
 * Payloads deliberately carry no clinical detail: type/title/body/link are the
 * same generic fields stored in the notifications table.
 */
@WebSocketGateway({ namespace: '/notifications', cors: { origin: '*' } })
export class NotificationsGateway implements OnGatewayConnection {
  @WebSocketServer()
  server: Server;

  constructor(private readonly jwtService: JwtService) {}

  handleConnection(client: Socket) {
    try {
      const token = client.handshake.auth?.token;
      const payload = this.jwtService.verify(token);
      if (!payload?.sub) throw new Error('No subject');
      client.data.user = { id: payload.sub, role: payload.role };
      client.join(this.room(payload.sub));
    } catch {
      client.disconnect();
    }
  }

  private room(userId: number) {
    return `user:${userId}`;
  }

  emitToUser(
    userId: number,
    payload: {
      id?: number;
      type: string;
      title: string;
      body: string;
      refId?: number | null;
      link?: string | null;
      createdAt?: Date;
    },
  ) {
    // The gateway may not be initialised during unit/seed scripts.
    if (!this.server) return;
    this.server.to(this.room(userId)).emit('notification', payload);
  }
}
