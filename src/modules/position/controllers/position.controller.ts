import { Controller, Get, Param } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { PositionService } from '../services/position.service';

@ApiTags('Positions')
@Controller()
export class PositionController {
  constructor(private readonly positionService: PositionService) {}

  @Get('positions/:address')
  getUserPositions(@Param('address') address: string) {
    return this.positionService.getUserPositions(address);
  }

  @Get('positions/:address/health')
  getUserHealth(@Param('address') address: string) {
    return this.positionService.getUserHealth(address);
  }

  @Get('reserves')
  getReserves() {
    return this.positionService.getReserves();
  }
}
