import { test, expect } from '@playwright/test';
import { PrismaClient } from '@prisma/client';
import { registerUser } from './helpers';
const prisma = new PrismaClient();
// 回归测试：点击弹窗外的遮罩应关闭新建/编辑弹窗；
// 点击面板内部不能误关闭。
// 曾经的 bug：遮罩是 overlay 的子元素，overlay 的 onClick 只认
// e.target === overlay，点在遮罩上 e.target 永远是遮罩 div，导致点背景没反应。
test('点击背景可关闭新建与编辑弹窗，点击面板内部不关闭', async ({ page }) => {
  const tag = Date.now();
  const email = `e2e-backdrop-${tag}@test.local`;
  await registerUser(page, '背景关闭', email);
  await page.waitForURL('**/', { timeout: 20000 });
  const user = await prisma.user.findUnique({ where: { email } });
  if (!user) throw new Error('用户创建失败');
  const project = await prisma.project.create({ data: { name: `弹窗项目-${tag}`, userId: user.id } });
  const cardTitle = `待编辑卡片-${tag}`;
  await prisma.card.create({
    data: { title: cardTitle, userId: user.id, projectId: project.id, status: 'todo', position: 0 },
  });

  try {
    await page.goto(`/?project=${project.id}`);
    await expect(page.getByText(cardTitle, { exact: true })).toBeVisible({ timeout: 15000 });

    // ── 新建卡片弹窗 ──
    await page.locator('.snap-x > div button').first().click();
    const addDialog = page.getByRole('dialog', { name: '新建卡片' });
    await expect(addDialog).toBeVisible();
    // 点面板内部（标题区域）不应关闭
    await addDialog.getByText('新建卡片', { exact: true }).click();
    await page.waitForTimeout(300);
    await expect(addDialog).toBeVisible();
    // 点背景关闭
    await page.mouse.click(30, 300);
    await expect(addDialog).toHaveCount(0, { timeout: 3000 });

    // ── 编辑卡片弹窗 ──
    await page.getByText(cardTitle, { exact: true }).first().click();
    const editDialog = page.getByRole('dialog', { name: '卡片详情' });
    await expect(editDialog).toBeVisible();
    // 点面板内部（标题输入框）不应关闭
    await editDialog.locator('input[placeholder="卡片标题"]').click();
    await page.waitForTimeout(300);
    await expect(editDialog).toBeVisible();
    // 点背景关闭
    await page.mouse.click(30, 300);
    await expect(editDialog).toHaveCount(0, { timeout: 3000 });
  } finally {
    await prisma.user.delete({ where: { id: user.id } }).catch(() => {});
    await prisma.$disconnect();
  }
});
