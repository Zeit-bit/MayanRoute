import type { Request, Response } from 'express';
import { QueryFailedError } from 'typeorm';
import { LuggageError, luggageRepository } from '../repositories/luggage.repository.js';

export async function updateLuggageStatus(req: Request, res: Response): Promise<void> {
  const id = req.params.id;
  const id_luggage = typeof id === 'string' && /^\d+$/.test(id) ? Number(id) : NaN;
  const { status, tag_code } = req.body ?? {};
  if (!Number.isInteger(id_luggage) || id_luggage < 1 || id_luggage > 2_147_483_647
      || (status !== 'IN_TRANSIT' && status !== 'UNLOADED' && status !== 'DELIVERED')
      || (tag_code !== undefined && typeof tag_code !== 'string')) {
    res.status(400).json({ error: 'Provide a valid luggage ID and an IN_TRANSIT, UNLOADED, or DELIVERED status' });
    return;
  }

  try {
    res.json(await luggageRepository.updateStatus(id_luggage, status, tag_code));
  } catch (error) {
    if (error instanceof LuggageError) {
      res.status(error.status).json({ error: error.message });
    } else if (error instanceof QueryFailedError && error.driverError.sqlState === '45000') {
      res.status(409).json({ error: error.driverError.sqlMessage });
    } else {
      throw error;
    }
  }
}
