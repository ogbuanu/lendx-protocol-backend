import { Module } from '@nestjs/common';
import { DatabaseModule } from '../../database/database.module';
import { AlertService } from './services/alert.service';
import { AlertController } from './controllers/alert.controller';
import { AlertSubscriptionRepository } from './repositories/alert-subscription.repository';
import { AlertProviders } from './providers/alert.providers';

@Module({
  imports: [DatabaseModule],
  providers: [AlertService, AlertSubscriptionRepository, ...AlertProviders],
  controllers: [AlertController],
  exports: [AlertService, AlertSubscriptionRepository],
})
export class AlertModule {}
