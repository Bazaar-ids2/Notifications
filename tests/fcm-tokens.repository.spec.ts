import { Test, TestingModule } from '@nestjs/testing';
import { getModelToken } from '@nestjs/mongoose';
import { FCMTokensRepository } from '../src/fcm-tokens/fcm-tokens.repository';
import { UserFCMTokens } from '../src/fcm-tokens/schemas/user-fcm-tokens.schema';
import { Model } from 'mongoose';
import { describe, beforeEach, it, expect, vi, afterEach } from 'vitest';

describe('FCMTokensRepository', () => {
  let repository: FCMTokensRepository;
  let model: Model<any>;

  const mockModel = {
    updateMany: vi.fn(),
    findByIdAndUpdate: vi.fn(),
    findById: vi.fn(),
  };

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        FCMTokensRepository,
        {
          provide: getModelToken(UserFCMTokens.name),
          useValue: mockModel,
        },
      ],
    }).compile();

    repository = module.get<FCMTokensRepository>(FCMTokensRepository);
    model = module.get<Model<any>>(getModelToken(UserFCMTokens.name));
    
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.clearAllMocks();
    vi.useRealTimers();
  });

  describe('addFCMTokenToUser', () => {
    it('should retry when a duplicate key error (11000) occurs', async () => {
      const userId = 'user1';
      const token = 'token123';

      // First call to updateMany succeeds
      mockModel.updateMany.mockResolvedValue({ acknowledged: true });

      // First call to findByIdAndUpdate fails with 11000
      mockModel.findByIdAndUpdate.mockReturnValueOnce({
        exec: vi.fn().mockRejectedValue({ code: 11000 }),
      });

      // Second call to findByIdAndUpdate succeeds
      const expectedResult = { _id: userId, tokens: [{ token }] };
      mockModel.findByIdAndUpdate.mockReturnValueOnce({
        exec: vi.fn().mockResolvedValue(expectedResult),
      });

      const promise = repository.addFCMTokenToUser(userId, token);

      // Fast-forward through the delay
      await vi.runAllTimersAsync();

      const result = await promise;

      expect(result).toEqual(expectedResult);
      expect(mockModel.updateMany).toHaveBeenCalledTimes(2);
      expect(mockModel.findByIdAndUpdate).toHaveBeenCalledTimes(2);
    });

    it('should throw error if max retries reached', async () => {
      const userId = 'user1';
      const token = 'token123';

      mockModel.updateMany.mockResolvedValue({ acknowledged: true });
      mockModel.findByIdAndUpdate.mockReturnValue({
        exec: vi.fn().mockRejectedValue({ code: 11000 }),
      });

      const expectation = expect(repository.addFCMTokenToUser(userId, token)).rejects.toMatchObject({ code: 11000 });
      
      await vi.runAllTimersAsync();
      await expectation;

      expect(mockModel.findByIdAndUpdate).toHaveBeenCalledTimes(3);
    });

    it('should throw other errors immediately', async () => {
      const userId = 'user1';
      const token = 'token123';

      mockModel.updateMany.mockResolvedValue({ acknowledged: true });
      mockModel.findByIdAndUpdate.mockReturnValue({
        exec: vi.fn().mockRejectedValue(new Error('Some other error')),
      });

      await expect(repository.addFCMTokenToUser(userId, token)).rejects.toThrow('Some other error');
      expect(mockModel.findByIdAndUpdate).toHaveBeenCalledTimes(1);
    });
  });

  describe('getTokensOfUser', () => {
    it('should return tokens if user exists', async () => {
      const userId = 'user1';
      const tokens = [{ token: 't1' }, { token: 't2' }];
      mockModel.findById.mockReturnValue({
        exec: vi.fn().mockResolvedValue({ tokens }),
      });

      const result = await repository.getTokensOfUser(userId);
      expect(result).toEqual(['t1', 't2']);
    });

    it('should return empty array if user does not exist', async () => {
      const userId = 'user1';
      mockModel.findById.mockReturnValue({
        exec: vi.fn().mockResolvedValue(null),
      });

      const result = await repository.getTokensOfUser(userId);
      expect(result).toEqual([]);
    });
  });

  describe('removeTokenOfUser', () => {
    it('should remove token and return updated document', async () => {
      const userId = 'user1';
      const token = 'token123';
      const expectedResult = { _id: userId, tokens: [] };
      
      mockModel.findByIdAndUpdate.mockReturnValue({
        exec: vi.fn().mockResolvedValue(expectedResult),
      });

      const result = await repository.removeTokenOfUser(userId, token);
      
      expect(result).toEqual(expectedResult);
      expect(mockModel.findByIdAndUpdate).toHaveBeenCalledWith(
        userId,
        { $pull: { tokens: { token } } },
        { returnDocument: 'after' }
      );
    });
  });
});
