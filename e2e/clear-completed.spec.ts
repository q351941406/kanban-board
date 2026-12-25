import { test, expect } from '@playwright/test';
import { PrismaClient } from '@prisma/client';
import { registerUser } from './helpers';
const prisma = new PrismaClient();
// 一键清空「已完成」列：只清当前项目的已完成卡片，
// 其它列的卡片、其它项目的已完成卡片都不能受影响；取消确认时不能删除任何东西。
test('清空已完成列：只删除当前项目的已完成卡片', async ({ page }) => {
  const tag = Date.now();
  const email = `e2e-clear-${tag}@test.local`;
  await registerUser(page, '清空回归', email);
  await page.waitForURL('**/', { timeout: 20000 });
  const user = await prisma.user.findUnique({ where: { email } });
  if (!user) throw new Error('用户创建失败');

  const projA = await prisma.project.create({ data: { name: `清空A-${tag}`, userId: user.id } });
  const projB = await prisma.project.create({ data: { name: `清空B-${tag}`, userId: user.id } });
  const doneA1 = await prisma.card.create({
    data: { title: `A-完成1-${tag}`, userId: user.id, projectId: projA.id, status: 'done', position: 0 },
  });
  const doneA2 = await prisma.card.create({
    data: { title: `A-完成2-${tag}`, userId: user.id, projectId: projA.id, status: 'done', position: 1 },
  });
  const todoA = await prisma.card.create({
    data: { title: `A-待办-${tag}`, userId: user.id, projectId: projA.id, status: 'todo', position: 0 },
  });
  const doneB = await prisma.card.create({
    data: { title: `B-完成-${tag}`, userId: user.id, projectId: projB.id, status: 'done', position: 0 },
  });
  await prisma.subtask.create({ data: { title: `子任务-${tag}`, cardId: doneA1.id } });
  await prisma.comment.create({ data: { content: `评论-${tag}`, cardId: doneA1.id, userId: user.id } });

  try {
    await page.goto(`/?project=${projA.id}`);
    await expect(page.getByText(doneA1.title, { exact: true })).toBeVisible({ timeout: 15000 });
    await expect(page.getByText(doneA2.title, { exact: true })).toBeVisible();
    const clearButton = page.getByRole('button', { name: '清空已完成' });
    await expect(clearButton).toBeVisible();

    // 取消确认：什么都不能删
    page.once('dialog', (d) => d.dismiss());
    await clearButton.click();
    await page.waitForTimeout(500);
    await expect(page.getByText(doneA1.title, { exact: true })).toBeVisible();

    // 确认清空
    page.once('dialog', (d) => d.accept());
    await clearButton.click();

    // UI：已完成列清空，按钮随之隐藏；待办卡片不受影响
    await expect(page.getByText(doneA1.title, { exact: true })).toHaveCount(0, { timeout: 15000 });
    await expect(page.getByText(doneA2.title, { exact: true })).toHaveCount(0);
    await expect(page.getByText(todoA.title, { exact: true })).toBeVisible();
    await expect(clearButton).toHaveCount(0);

    // DB：只删了项目 A 的已完成卡片及其子任务/评论
    await expect
      .poll(
        async () =>
          prisma.card.count({ where: { projectId: projA.id, status: 'done' } }),
        { timeout: 10000 },
      )
      .toBe(0);
    expect(await prisma.card.findUnique({ where: { id: todoA.id } })).not.toBeNull();
    expect(await prisma.card.findUnique({ where: { id: doneB.id } })).not.toBeNull();
    expect(await prisma.subtask.count({ where: { cardId: doneA1.id } })).toBe(0);
    expect(await prisma.comment.count({ where: { cardId: doneA1.id } })).toBe(0);

    // 项目 B 的已完成卡片仍在看板上
    await page.goto(`/?project=${projB.id}`);
    await expect(page.getByText(doneB.title, { exact: true })).toBeVisible({ timeout: 15000 });
  } finally {
    await prisma.user.delete({ where: { id: user.id } }).catch(() => {});
    await prisma.$disconnect();
  }
});
