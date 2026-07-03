import * as sgMail from '@sendgrid/mail';
import { AlertService } from '../../src/modules/alert/services/alert.service';
import { AlertSubscriptionRepository } from '../../src/modules/alert/repositories/alert-subscription.repository';

jest.mock('@sendgrid/mail', () => ({
  setApiKey: jest.fn(),
  send: jest.fn(),
}));

describe('AlertService', () => {
  let alertRepo: jest.Mocked<AlertSubscriptionRepository>;
  let configGet: jest.Mock;

  const buildService = (sendGridApiKey?: string) => {
    alertRepo = {
      upsertSubscription: jest.fn(),
      deleteByAddress: jest.fn(),
      findByAddress: jest.fn(),
    } as any;

    configGet = jest.fn((key: string) => {
      if (key === 'SENDGRID_API_KEY') return sendGridApiKey;
      if (key === 'SENDGRID_FROM_EMAIL') return 'noreply@lendx.finance';
      return undefined;
    });

    return new AlertService(alertRepo, { get: configGet } as any);
  };

  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe('constructor / SendGrid init', () => {
    it('does not call setApiKey when no real key is configured (placeholder value)', () => {
      buildService('your_sendgrid_api_key');

      expect(sgMail.setApiKey).not.toHaveBeenCalled();
    });

    it('does not call setApiKey when the key is empty/undefined', () => {
      buildService(undefined);

      expect(sgMail.setApiKey).not.toHaveBeenCalled();
    });

    it('calls setApiKey when a real-looking SendGrid key is configured', () => {
      buildService('SG.real-key-value');

      expect(sgMail.setApiKey).toHaveBeenCalledWith('SG.real-key-value');
    });
  });

  describe('subscribe', () => {
    it('upserts the subscription (lowercased address) and returns a success IResponse', async () => {
      const service = buildService(undefined);
      alertRepo.upsertSubscription.mockResolvedValue(undefined);

      const result = await service.subscribe(
        '0xABC123',
        'user@example.com',
        '1.2',
      );

      expect(alertRepo.upsertSubscription).toHaveBeenCalledWith({
        userAddress: '0xabc123',
        email: 'user@example.com',
        alertThreshold: '1.2',
      });
      expect(result.status).toBe(true);
      expect(result.data).toBeNull();
    });

    it('omits alertThreshold from the upsert payload when not provided', async () => {
      const service = buildService(undefined);
      alertRepo.upsertSubscription.mockResolvedValue(undefined);

      await service.subscribe('0xABC123', 'user@example.com');

      expect(alertRepo.upsertSubscription).toHaveBeenCalledWith({
        userAddress: '0xabc123',
        email: 'user@example.com',
      });
    });

    it('returns an error IResponse (never throws) when the repository fails', async () => {
      const service = buildService(undefined);
      alertRepo.upsertSubscription.mockRejectedValue(new Error('db down'));

      const result = await service.subscribe('0xabc', 'user@example.com');

      expect(result.status).toBe(false);
      expect(result.data).toBeNull();
    });
  });

  describe('unsubscribe', () => {
    it('deletes by lowercased address and returns a success IResponse', async () => {
      const service = buildService(undefined);
      alertRepo.deleteByAddress.mockResolvedValue(undefined);

      const result = await service.unsubscribe('0xABC123');

      expect(alertRepo.deleteByAddress).toHaveBeenCalledWith('0xabc123');
      expect(result.status).toBe(true);
    });

    it('returns an error IResponse (never throws) when the repository fails', async () => {
      const service = buildService(undefined);
      alertRepo.deleteByAddress.mockRejectedValue(new Error('db down'));

      const result = await service.unsubscribe('0xabc');

      expect(result.status).toBe(false);
      expect(result.data).toBeNull();
    });
  });

  describe('sendHealthFactorAlert', () => {
    it('no-ops (does not call sgMail.send) when no valid API key is configured', async () => {
      const service = buildService(undefined);

      await service.sendHealthFactorAlert('user@example.com', '0xabc', '0.95');

      expect(sgMail.send).not.toHaveBeenCalled();
    });

    it('no-ops when only the placeholder API key is configured', async () => {
      const service = buildService('your_sendgrid_api_key');

      await service.sendHealthFactorAlert('user@example.com', '0xabc', '0.95');

      expect(sgMail.send).not.toHaveBeenCalled();
    });

    it('sends via sgMail when a valid API key is configured', async () => {
      const service = buildService('SG.real-key-value');
      (sgMail.send as jest.Mock).mockResolvedValue(undefined);

      await service.sendHealthFactorAlert('user@example.com', '0xabc', '0.95');

      expect(sgMail.send).toHaveBeenCalledWith(
        expect.objectContaining({
          to: 'user@example.com',
          from: 'noreply@lendx.finance',
        }),
      );
    });

    it('logs and does not throw when sgMail.send rejects', async () => {
      const service = buildService('SG.real-key-value');
      (sgMail.send as jest.Mock).mockRejectedValue(new Error('send failed'));
      const loggerSpy = jest
        .spyOn((service as any).logger, 'error')
        .mockImplementation(() => undefined);

      await expect(
        service.sendHealthFactorAlert('user@example.com', '0xabc', '0.95'),
      ).resolves.toBeUndefined();
      expect(loggerSpy).toHaveBeenCalledWith(
        expect.stringContaining('send failed'),
      );
    });
  });
});
