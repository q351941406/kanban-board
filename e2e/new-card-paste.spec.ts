import { test, expect } from '@playwright/test';
import { PrismaClient } from '@prisma/client';
import { registerUser } from './helpers';
const prisma = new PrismaClient();
// 回归测试：新建卡片时「标题全选复制 → Tab 到描述 → 粘贴」必须落在描述框里，
// 并且提交时描述内容要正确入库。
test('新建卡片：复制标题后 Tab 到描述粘贴并创建成功', async ({ page }) => {
  const tag = Date.now();
  const email = `e2e-paste-${tag}@test.local`;
  await registerUser(page, '粘贴回归', email);
  await page.waitForURL('**/', { timeout: 20000 });
  const user = await prisma.user.findUnique({ where: { email } });
  if (!user) throw new Error('用户创建失败');
  const project = await prisma.project.create({ data: { name: `粘贴项目-${tag}`, userId: user.id } });
  const text = `复制粘贴内容-${tag}`;

  try {
    await page.goto(`/?project=${project.id}`);
    await expect(page.locator('.snap-x > div button').first()).toBeVisible({ timeout: 15000 });

    await page.locator('.snap-x > div button').first().click();
    const dialog = page.getByRole('dialog', { name: '新建卡片' });
    await expect(dialog).toBeVisible();

    const title = page.getByPlaceholder('输入卡片标题...');
    const desc = page.getByPlaceholder('添加描述...');
    await expect(title).toBeFocused();
    await page.keyboard.type(text);
    await page.keyboard.press('ControlOrMeta+a');
    await page.keyboard.press('ControlOrMeta+c');
    await page.keyboard.press('Tab');
    await expect(desc).toBeFocused();
    await page.keyboard.press('ControlOrMeta+v');

    await expect(desc).toHaveValue(text);
    await expect(title).toHaveValue(text);

    await dialog.getByRole('button', { name: '创建', exact: true }).click();
    await expect(page.getByText(text, { exact: true })).toBeVisible({ timeout: 15000 });

    await expect
      .poll(
        async () =>
          prisma.card.findFirst({
            where: { projectId: project.id, title: text },
            select: { description: true },
          }),
        { timeout: 10000 },
      )
      .toEqual({ description: text });
  } finally {
    await prisma.user.delete({ where: { id: user.id } }).catch(() => {});
    await prisma.$disconnect();
  }
});
