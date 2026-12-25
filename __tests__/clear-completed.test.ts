import { describe, it, expect, vi, beforeEach } from 'vitest';

const {
  mockGetCurrentUser,
  mockDeleteFromR2,
  mockRevalidatePath,
  mockProjectFindFirst,
  mockCardFindMany,
  mockCardDeleteMany,
  mockAttachmentDeleteMany,
  mockCommentDeleteMany,
  mockSubtaskDeleteMany,
  mockTransaction,
} = vi.hoisted(() => ({
  mockGetCurrentUser: vi.fn(),
  mockDeleteFromR2: vi.fn(),
  mockRevalidatePath: vi.fn(),
  mockProjectFindFirst: vi.fn(),
  mockCardFindMany: vi.fn(),
  mockCardDeleteMany: vi.fn(),
  mockAttachmentDeleteMany: vi.fn(),
  mockCommentDeleteMany: vi.fn(),
  mockSubtaskDeleteMany: vi.fn(),
  mockTransaction: vi.fn(),
}));

vi.mock('@/lib/prisma', () => ({
  prisma: {
    project: { findFirst: mockProjectFindFirst },
    card: { findMany: mockCardFindMany, deleteMany: mockCardDeleteMany },
    attachment: { deleteMany: mockAttachmentDeleteMany },
    comment: { deleteMany: mockCommentDeleteMany },
    subtask: { deleteMany: mockSubtaskDeleteMany },
    $transaction: mockTransaction,
  },
}));
vi.mock('@/lib/auth', () => ({
  getCurrentUser: mockGetCurrentUser,
  signToken: vi.fn(),
  setAuthCookie: vi.fn(),
  clearAuthCookie: vi.fn(),
}));
vi.mock('@/lib/r2', () => ({
  deleteFromR2: mockDeleteFromR2,
}));
vi.mock('@/lib/attachments', () => ({
  createAttachmentForCard: vi.fn(),
  deleteAttachmentById: vi.fn(),
}));
vi.mock('next/cache', () => ({
  revalidatePath: mockRevalidatePath,
}));

const { clearCompletedCards } = await import('@/app/actions');

const USER = { id: 'user-1', email: 'u@test.local', name: 'Tester' };
const PROJECT_ID = 'project-1';

describe('clearCompletedCards', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockGetCurrentUser.mockResolvedValue(USER);
    mockProjectFindFirst.mockResolvedValue({ id: PROJECT_ID });
    mockTransaction.mockImplementation(async (ops: unknown[]) => ops);
    mockCardDeleteMany.mockResolvedValue({ count: 2 });
    mockAttachmentDeleteMany.mockResolvedValue({ count: 1 });
    mockCommentDeleteMany.mockResolvedValue({ count: 0 });
    mockSubtaskDeleteMany.mockResolvedValue({ count: 0 });
    mockDeleteFromR2.mockResolvedValue(undefined);
  });

  it('未登录时抛出错误', async () => {
    mockGetCurrentUser.mockResolvedValue(null);
    await expect(clearCompletedCards(PROJECT_ID)).rejects.toThrow('未登录');
    expect(mockProjectFindFirst).not.toHaveBeenCalled();
  });

  it('项目不属于当前用户时抛出错误', async () => {
    mockProjectFindFirst.mockResolvedValue(null);
    await expect(clearCompletedCards(PROJECT_ID)).rejects.toThrow('项目不存在');
    expect(mockProjectFindFirst).toHaveBeenCalledWith({
      where: { id: PROJECT_ID, userId: USER.id },
      select: { id: true },
    });
    expect(mockCardFindMany).not.toHaveBeenCalled();
  });

  it('已完成列没有卡片时直接返回 0，不做任何删除', async () => {
    mockCardFindMany.mockResolvedValue([]);
    await expect(clearCompletedCards(PROJECT_ID)).resolves.toEqual({ count: 0 });
    expect(mockDeleteFromR2).not.toHaveBeenCalled();
    expect(mockTransaction).not.toHaveBeenCalled();
    expect(mockRevalidatePath).not.toHaveBeenCalled();
  });

  it('只删除当前项目、当前用户的已完成卡片及其子任务/评论/附件', async () => {
    mockCardFindMany.mockResolvedValue([
      { id: 'card-1', attachments: [{ storageKey: 'user-1/project-1/card-1/a/file.png' }] },
      { id: 'card-2', attachments: [] },
    ]);

    await expect(clearCompletedCards(PROJECT_ID)).resolves.toEqual({ count: 2 });

    expect(mockCardFindMany).toHaveBeenCalledWith({
      where: { userId: USER.id, projectId: PROJECT_ID, status: 'done' },
      select: { id: true, attachments: { select: { storageKey: true } } },
    });
    expect(mockDeleteFromR2).toHaveBeenCalledTimes(1);
    expect(mockDeleteFromR2).toHaveBeenCalledWith('user-1/project-1/card-1/a/file.png');

    const deletedIds = { in: ['card-1', 'card-2'] };
    expect(mockAttachmentDeleteMany).toHaveBeenCalledWith({ where: { cardId: deletedIds } });
    expect(mockCommentDeleteMany).toHaveBeenCalledWith({ where: { cardId: deletedIds } });
    expect(mockSubtaskDeleteMany).toHaveBeenCalledWith({ where: { cardId: deletedIds } });
    expect(mockCardDeleteMany).toHaveBeenCalledWith({
      where: { id: deletedIds, userId: USER.id, projectId: PROJECT_ID, status: 'done' },
    });
    expect(mockTransaction).toHaveBeenCalledTimes(1);
    expect(mockRevalidatePath).toHaveBeenCalledWith('/');
  });

  it('R2 删除失败不阻断数据库清理', async () => {
    mockCardFindMany.mockResolvedValue([
      { id: 'card-1', attachments: [{ storageKey: 'key-1' }] },
    ]);
    mockDeleteFromR2.mockRejectedValue(new Error('R2 down'));

    await expect(clearCompletedCards(PROJECT_ID)).resolves.toEqual({ count: 1 });
    expect(mockTransaction).toHaveBeenCalledTimes(1);
    expect(mockCardDeleteMany).toHaveBeenCalled();
  });
});
