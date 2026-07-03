import { Body, Controller, Delete, Param, Post } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { AlertService } from '../services/alert.service';
import { SubscribeAlertDto } from '../dtos/alert.dto';

@ApiTags('Alerts')
@Controller('alerts')
export class AlertController {
  constructor(private readonly alertService: AlertService) {}

  @Post('subscribe')
  subscribe(@Body() dto: SubscribeAlertDto) {
    return this.alertService.subscribe(
      dto.userAddress,
      dto.email,
      dto.alertThreshold,
    );
  }

  @Delete(':address')
  unsubscribe(@Param('address') address: string) {
    return this.alertService.unsubscribe(address);
  }
}
