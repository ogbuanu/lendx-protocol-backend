import {
  WebSocketGateway,
  WebSocketServer,
  OnGatewayConnection,
  OnGatewayDisconnect,
} from '@nestjs/websockets';
import { Logger } from '@nestjs/common';
import { Server, Socket } from 'socket.io';

@WebSocketGateway({ cors: { origin: '*' }, namespace: '/lendx' })
export class LendXGateway implements OnGatewayConnection, OnGatewayDisconnect {
  @WebSocketServer() server: Server;
  private readonly logger = new Logger(LendXGateway.name);

  handleConnection(client: Socket) {
    const address = client.handshake.auth?.address as string;
    if (address) client.join(`user:${address.toLowerCase()}`);
    this.logger.log(`Client connected: ${client.id}`);
  }

  handleDisconnect(client: Socket) {
    this.logger.log(`Client disconnected: ${client.id}`);
  }

  emitHealthFactor(address: string, healthFactor: string) {
    this.server
      .to(`user:${address.toLowerCase()}`)
      .emit('health-factor', { address, healthFactor });
  }

  emitLiquidationOpportunities(opportunities: any[]) {
    this.server.emit('liquidation-opportunities', opportunities);
  }

  emitReserveUpdate(reserves: any[]) {
    this.server.emit('reserve-update', reserves);
  }
}
