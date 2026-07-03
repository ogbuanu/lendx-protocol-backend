import { Injectable, Logger } from '@nestjs/common';
import * as sgMail from '@sendgrid/mail';
import { ConfigService } from '@nestjs/config';
import { AlertSubscriptionRepository } from '../repositories/alert-subscription.repository';
import { successResponse, errorResponse } from '../../../commons/utils/helper';
import { IResponse } from '../../../commons/interfaces';

@Injectable()
export class AlertService {
  private readonly logger = new Logger(AlertService.name);
  private readonly sendGridReady: boolean;

  constructor(
    private readonly alertRepo: AlertSubscriptionRepository,
    private readonly configService: ConfigService,
  ) {
    // SENDGRID_API_KEY is a placeholder in local .env and unset in CI —
    // @sendgrid/mail throws on setApiKey/send with an invalid key, so we
    // must not call it unless a real-looking key is configured. This keeps
    // the module constructible (and the app bootable) without live creds,
    // matching the same constraint applied to Web3Service.
    const apiKey = this.configService.get<string>('SENDGRID_API_KEY');
    this.sendGridReady = typeof apiKey === 'string' && apiKey.startsWith('SG.');
    if (this.sendGridReady) {
      sgMail.setApiKey(apiKey as string);
    } else {
      this.logger.warn(
        'SENDGRID_API_KEY not configured — email alerts are disabled',
      );
    }
  }

  async subscribe(
    userAddress: string,
    email: string,
    alertThreshold?: string,
  ): Promise<IResponse<null>> {
    try {
      await this.alertRepo.upsertSubscription({
        userAddress: userAddress.toLowerCase(),
        email,
        ...(alertThreshold ? { alertThreshold } : {}),
      });
      return successResponse(null, 'Alert subscription created');
    } catch (err) {
      return errorResponse(err, 'Failed to subscribe');
    }
  }

  async unsubscribe(userAddress: string): Promise<IResponse<null>> {
    try {
      await this.alertRepo.deleteByAddress(userAddress.toLowerCase());
      return successResponse(null, 'Alert subscription removed');
    } catch (err) {
      return errorResponse(err, 'Failed to unsubscribe');
    }
  }

  async sendHealthFactorAlert(
    email: string,
    userAddress: string,
    healthFactor: string,
  ): Promise<void> {
    if (!this.sendGridReady) {
      this.logger.warn(
        `Skipping health factor alert to ${email} — SendGrid not configured`,
      );
      return;
    }

    try {
      await sgMail.send({
        to: email,
        from: this.configService.get('SENDGRID_FROM_EMAIL'),
        subject: '⚠️ LendX: Your health factor is dangerously low',
        html: `
          <h2>Health Factor Alert</h2>
          <p>Your wallet <strong>${userAddress}</strong> has a health factor of <strong>${healthFactor}</strong>.</p>
          <p>If your health factor drops below 1.0, your position will be liquidated.</p>
          <p><a href="https://lendx.finance/dashboard">View your position</a></p>
        `,
      });
    } catch (err) {
      this.logger.error(`Failed to send alert to ${email}: ${err.message}`);
    }
  }
}
