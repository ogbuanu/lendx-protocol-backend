import { Global, Module } from '@nestjs/common';
import { LendXGateway } from './websocket.gateway';

@Global()
@Module({
  providers: [LendXGateway],
  exports: [LendXGateway],
})
export class WebsocketModule {}
