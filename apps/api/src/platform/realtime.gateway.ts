import { Logger } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import {
  OnGatewayConnection,
  WebSocketGateway,
  WebSocketServer,
} from '@nestjs/websockets';
import { parse as parseCookie } from 'cookie';
import type { Server, Socket } from 'socket.io';
import { ACCESS_COOKIE } from '../common/auth.guard';

/**
 * One Socket.IO connection per signed-in browser/app.
 * Each socket joins the room `user:<id>`, so services can push to a person wherever they are.
 */
@WebSocketGateway({
  cors: { origin: (process.env.APP_URL ?? 'http://localhost:3000').split(','), credentials: true },
})
export class RealtimeGateway implements OnGatewayConnection {
  private readonly logger = new Logger(RealtimeGateway.name);
  @WebSocketServer() server: Server;

  constructor(private readonly jwt: JwtService) {}

  async handleConnection(socket: Socket) {
    try {
      const cookies = parseCookie(socket.handshake.headers.cookie ?? '');
      const token =
        (socket.handshake.auth?.token as string | undefined) ?? cookies[ACCESS_COOKIE] ?? undefined;
      if (!token) throw new Error('no token');
      const payload = await this.jwt.verifyAsync<{ sub: string; typ?: string }>(token);
      if (payload.typ) throw new Error('not an access token');
      socket.data.userId = payload.sub;
      await socket.join(`user:${payload.sub}`);
    } catch {
      socket.emit('auth:error');
      socket.disconnect(true);
    }
  }

  emitToUser(userId: string, event: string, data: unknown) {
    if (!this.server) return;
    this.server.to(`user:${userId}`).emit(event, data);
  }

  emitToUsers(userIds: string[], event: string, data: unknown) {
    if (!this.server || userIds.length === 0) return;
    this.server.to(userIds.map((id) => `user:${id}`)).emit(event, data);
  }

  log(msg: string) {
    this.logger.log(msg);
  }
}
