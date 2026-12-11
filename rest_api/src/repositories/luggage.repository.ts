import { AppDataSource } from '../config/data_source.js';
import { Luggage, type LuggageStatus } from '../entities/luggage.entity.js';

export type NextLuggageStatus = 'IN_TRANSIT' | 'UNLOADED' | 'DELIVERED';

const nextStatus: Partial<Record<LuggageStatus, NextLuggageStatus>> = {
  DOCUMENTED: 'IN_TRANSIT',
  IN_TRANSIT: 'UNLOADED',
  UNLOADED: 'DELIVERED',
};

export class LuggageError extends Error {
  constructor(public readonly status: 404 | 409, message: string) {
    super(message);
  }
}

export const luggageRepository = {
  async updateStatus(id_luggage: number, status: NextLuggageStatus, tag_code?: string) {
    return AppDataSource.transaction(async manager => {
      const luggage = await manager.findOne(Luggage, {
        where: { id_luggage },
        lock: { mode: 'pessimistic_write' },
      });
      if (!luggage) throw new LuggageError(404, 'Luggage not found');
      if (nextStatus[luggage.status] !== status) {
        throw new LuggageError(409, `Cannot change luggage status from ${luggage.status} to ${status}`);
      }

      if (status === 'DELIVERED') {
        // The trigger rejects the update if the presented tag did not match.
        const tag_validated = tag_code === luggage.tag_code;
        await manager.update(Luggage, { id_luggage }, {
          status,
          tag_validated,
          delivered_at: tag_validated ? () => 'CURRENT_TIMESTAMP' : null,
        });
      } else {
        await manager.update(Luggage, { id_luggage }, { status });
      }

      const updated = await manager.findOneByOrFail(Luggage, { id_luggage });
      return {
        id_luggage,
        status: updated.status,
        tag_validated: updated.tag_validated,
        delivered_at: updated.delivered_at,
      };
    });
  },
};
