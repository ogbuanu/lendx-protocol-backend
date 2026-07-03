import { LendXGateway } from '../../src/modules/websocket/websocket.gateway';

describe('LendXGateway', () => {
  let gateway: LendXGateway;
  let mockTo: jest.Mock;
  let mockEmit: jest.Mock;
  let mockServer: { to: jest.Mock; emit: jest.Mock };

  beforeEach(() => {
    mockEmit = jest.fn();
    mockTo = jest.fn().mockReturnValue({ emit: mockEmit });
    mockServer = { to: mockTo, emit: mockEmit };

    gateway = new LendXGateway();
    gateway.server = mockServer as any;
  });

  describe('emitHealthFactor', () => {
    it('targets the lowercased user room and emits the health-factor event', () => {
      gateway.emitHealthFactor('0xABC123', '1.05');

      expect(mockTo).toHaveBeenCalledWith('user:0xabc123');
      expect(mockEmit).toHaveBeenCalledWith('health-factor', {
        address: '0xABC123',
        healthFactor: '1.05',
      });
    });
  });

  describe('emitLiquidationOpportunities', () => {
    it('broadcasts liquidation-opportunities to all connected clients', () => {
      const opportunities = [
        { userAddress: '0xuser1' },
        { userAddress: '0xuser2' },
      ];

      gateway.emitLiquidationOpportunities(opportunities);

      expect(mockTo).not.toHaveBeenCalled();
      expect(mockEmit).toHaveBeenCalledWith(
        'liquidation-opportunities',
        opportunities,
      );
    });
  });

  describe('emitReserveUpdate', () => {
    it('broadcasts reserve-update to all connected clients', () => {
      const reserves = [{ asset: '0xweth' }, { asset: '0xusdc' }];

      gateway.emitReserveUpdate(reserves);

      expect(mockTo).not.toHaveBeenCalled();
      expect(mockEmit).toHaveBeenCalledWith('reserve-update', reserves);
    });
  });

  describe('handleConnection', () => {
    it('joins the lowercased user room when an address is present in handshake auth', () => {
      const mockJoin = jest.fn();
      const client = {
        id: 'socket-1',
        handshake: { auth: { address: '0xABC123' } },
        join: mockJoin,
      };

      gateway.handleConnection(client as any);

      expect(mockJoin).toHaveBeenCalledWith('user:0xabc123');
    });

    it('does not attempt to join a room when no address is present', () => {
      const mockJoin = jest.fn();
      const client = {
        id: 'socket-2',
        handshake: { auth: {} },
        join: mockJoin,
      };

      gateway.handleConnection(client as any);

      expect(mockJoin).not.toHaveBeenCalled();
    });
  });
});
