import { expect, test } from '@playwright/test'
import { expectNoA11yViolations } from './helpers/axe'

test.describe('ForgeER Simplified Canvas Studio & Accessibility', () => {
  test('Single-row header, closed right drawer, clean E-Commerce layout, double-click & Link mode wiring, edge popover, and WCAG 2.2 AA', async ({
    page,
  }) => {
    test.setTimeout(60_000)
    const consoleErrors: string[] = []
    const pageErrors: string[] = []

    page.on('console', (msg) => {
      if (msg.type() === 'error') {
        consoleErrors.push(msg.text())
      }
    })
    page.on('pageerror', (err) => {
      pageErrors.push(err.message)
    })

    await page.emulateMedia({ reducedMotion: 'reduce' })
    await page.goto('/')
    await expect(page.getByText('ForgeER')).toBeVisible()
    await expect(page.locator('.vue-flow__node').first()).toBeVisible()
    await expect(page.getByTestId('autosave-status-pill')).toContainText('Saved')

    // 1. Right drawer starts CLOSED on load & top chrome is ONE slim 48px row
    await expect(page.getByTestId('right-overlay-drawer')).toHaveCount(0)
    const headerBox = await page.getByTestId('studio-header').boundingBox()
    expect(headerBox).not.toBeNull()
    if (headerBox) {
      expect(headerBox.height).toBeLessThanOrEqual(52)
    }

    // E-Commerce Orders clean layout & zero entity_6 + singular FK names + no overlapping boxes
    await expect(page.getByText('entity_6')).toHaveCount(0)
    await expect(page.getByText('customer_id').first()).toBeVisible()
    await expect(page.getByText('category_id').first()).toBeVisible()
    const cardBoxes = await Promise.all([
      page.getByTestId('entity-node-ent-customer').boundingBox(),
      page.getByTestId('entity-node-ent-purchase-order').boundingBox(),
      page.getByTestId('entity-node-ent-product').boundingBox(),
      page.getByTestId('entity-node-ent-category').boundingBox(),
    ])
    for (let i = 0; i < cardBoxes.length; i += 1) {
      for (let j = i + 1; j < cardBoxes.length; j += 1) {
        const a = cardBoxes[i]
        const b = cardBoxes[j]
        if (a && b) {
          const overlaps =
            a.x < b.x + b.width &&
            a.x + a.width > b.x &&
            a.y < b.y + b.height &&
            a.y + a.height > b.y
          expect(overlaps, `Cards ${i} and ${j} overlap`).toBe(false)
        }
      }
    }

    // Audit Dark Monochrome WCAG 2.2 AA
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark')
    await expectNoA11yViolations(page, 'Obsidian Dark Simplified Studio')

    // 2. Test wheel zoom + bottom-left capsule + Move drag pan
    await page.mouse.move(400, 350)
    await page.mouse.wheel(0, -120)
    await expect(page.getByTestId('bottom-zoom-capsule')).toBeVisible()

    // 3. Open Templates via Overflow menu -> Load Blank Canvas
    await page.getByTestId('header-more-btn').click()
    await page.getByTestId('open-templates-btn').click()
    await page.getByTestId('template-card-blank-canvas').click()
    await expect(page.getByTestId('blank-canvas-card')).toBeVisible()

    // Dismiss blank canvas hint and test double-click empty canvas table creation
    await page.getByLabel('Dismiss blank canvas hint').click()
    await page.locator('.vue-flow__pane').dblclick({ position: { x: 220, y: 240 } })
    const rename1 = page.getByLabel('Entity table name')
    await expect(rename1).toBeFocused()
    await rename1.fill('customers')
    await rename1.press('Enter')

    // Double-click empty canvas on the right to create second table
    await page.locator('.vue-flow__pane').dblclick({ position: { x: 640, y: 240 } })
    const rename2 = page.getByLabel('Entity table name')
    await expect(rename2).toBeFocused()
    await rename2.fill('orders')
    await rename2.press('Enter')

    // 4. Whole-card drop OR empty drop Cancel leaves 0 dangling edges
    const nodes = page.locator('[data-testid^="entity-node-"]')
    await expect(nodes).toHaveCount(2)
    await nodes.nth(0).hover()
    const rightHandle = nodes.nth(0).locator('[data-handleid="right"]')
    const rhBox = await rightHandle.boundingBox()
    expect(rhBox).not.toBeNull()
    if (rhBox) {
      await page.mouse.move(rhBox.x + rhBox.width / 2, rhBox.y + rhBox.height / 2)
      await page.mouse.down()
      await page.mouse.move(rhBox.x + 80, rhBox.y + 180, { steps: 10 })
      await page.mouse.up()
      const popover = page.getByTestId('drop-connect-popover')
      await expect(popover).toBeVisible()
      await popover.getByRole('button', { name: 'Cancel' }).click()
      await expect(page.locator('.vue-flow__edge')).toHaveCount(0)
    }

    // Drag handle directly onto target TABLE BODY (not tiny handle dot) -> connects cleanly!
    const tgtBodyBox = await nodes.nth(1).boundingBox()
    const rh1 = await rightHandle.boundingBox()
    if (rh1 && tgtBodyBox) {
      await page.mouse.move(rh1.x + rh1.width / 2, rh1.y + rh1.height / 2)
      await page.mouse.down()
      await page.mouse.move(
        tgtBodyBox.x + tgtBodyBox.width / 2,
        tgtBodyBox.y + tgtBodyBox.height / 2,
        { steps: 12 },
      )
      await page.mouse.up()
    }
    await expect(page.locator('.vue-flow__edge')).toHaveCount(1)
    // Singular FK customer_id auto-generated inside orders!
    await expect(nodes.nth(1).getByText('customer_id')).toBeVisible()

    // Compact EdgeQuickPopover opens (NOT giant right sidebar)
    await expect(page.getByTestId('right-overlay-drawer')).toHaveCount(0)
    const edgePopover = page.getByTestId('edge-quick-popover')
    await expect(edgePopover).toBeVisible()
    await expect(page.getByTestId('edge-popover-header')).toContainText('customers → orders')
    await edgePopover.getByRole('button', { name: 'M:N', exact: true }).click()
    await expect(page.getByText('AUTO JUNCTION').first()).toBeVisible()

    // 5. One-Click Link Mode (`C` key) creates a second edge cleanly
    await page.keyboard.press('Escape')
    await page.keyboard.press('c')
    await expect(page.getByTestId('link-mode-hint')).toBeVisible()
    await nodes.nth(1).click({ position: { x: 60, y: 40 } })
    await nodes.nth(0).click({ position: { x: 60, y: 40 } })
    await expect(page.locator('.vue-flow__edge')).toHaveCount(2)
    await page.keyboard.press('Escape')
    await expect(page.getByTestId('edge-quick-popover')).toHaveCount(0)

    // 6. Click edge pill -> EdgeQuickPopover -> More -> Full Inspector Overlay Drawer (280px)
    await page.locator('[data-edge-pill-id]').first().click()
    await expect(page.getByTestId('edge-quick-popover')).toBeVisible()
    await page.getByTestId('edge-popover-more-btn').click()
    const drawer = page.getByTestId('right-overlay-drawer')
    await expect(drawer).toBeVisible()
    const drawerBox = await drawer.boundingBox()
    if (drawerBox) {
      expect(drawerBox.width).toBeLessThanOrEqual(284)
    }

    // 7. Keyboard Explorer & SQL Studio Explain Line
    await page.getByTestId('taskbar-tab-explorer').click()
    const firstTreeItem = page.locator('[role="treeitem"]').first()
    await firstTreeItem.focus()
    await page.keyboard.press('ArrowDown')
    await page.keyboard.press('Enter')
    await expect(page.getByText('Entity Inspector')).toBeVisible()

    await page.getByTestId('open-sql-studio-btn').click()
    const sqlLine = page.locator('[data-testid^="sql-line-"]', { hasText: 'CREATE TABLE' }).first()
    await expect(sqlLine).toBeVisible()
    await sqlLine.hover()
    await expect(page.getByTestId('sql-explain-bar')).toContainText('Creates')
    await page.keyboard.press('Escape')

    // 8. Switch to Light theme via overflow menu & run axe-core WCAG 2.2 AA
    await page.getByTestId('header-more-btn').click()
    await page.getByTestId('theme-toggle-btn').click()
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'light')
    await expectNoA11yViolations(page, 'Light Monochrome Simplified Studio')

    // 9. About privacy dialog
    await page.getByTestId('header-more-btn').click()
    await page.getByTestId('open-about-btn').click()
    await expect(page.getByText('Your data never leaves your browser')).toBeVisible()

    expect(consoleErrors).toEqual([])
    expect(pageErrors).toEqual([])
  })

  test('Touch viewport keeps connection handle targets >= 24px', async ({ browser }) => {
    const context = await browser.newContext({
      viewport: { width: 390, height: 844 },
      hasTouch: true,
      isMobile: true,
    })
    const page = await context.newPage()
    await page.goto('/')
    const handle = page.locator('.forge-handle').first()
    await expect(handle).toBeVisible()
    const box = await handle.boundingBox()
    expect(box).not.toBeNull()
    if (box) {
      expect(box.width).toBeGreaterThanOrEqual(24)
      expect(box.height).toBeGreaterThanOrEqual(24)
    }
    await context.close()
  })

  test('Templates menu Blank Canvas flow, SQL empty state, AMOLED pure black, and WCAG 2.2 AA', async ({
    page,
  }) => {
    const consoleErrors: string[] = []
    const pageErrors: string[] = []
    page.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(msg.text())
    })
    page.on('pageerror', (err) => pageErrors.push(err.message))

    await page.emulateMedia({ reducedMotion: 'reduce' })
    await page.goto('/')

    // Verify true AMOLED pure black canvas background
    const darkCanvasBg = await page
      .getByTestId('canvas-root')
      .evaluate((el) => getComputedStyle(el).backgroundColor)
    expect(darkCanvasBg).toBe('rgb(0, 0, 0)')

    // Open direct header Templates menu -> pick Blank Canvas (first item)
    const projectOptionsBefore = await page.locator('#project-switcher option').count()
    await page.getByTestId('header-templates-btn').click()
    await expect(page.getByTestId('header-template-blank-canvas')).toBeVisible()
    await page.getByTestId('header-template-blank-canvas').click()

    // Verify empty grid, onboarding card, 0 err · 0 warn, hidden minimap, prior project preserved
    const projectOptionsAfter = await page.locator('#project-switcher option').count()
    expect(projectOptionsAfter).toBe(projectOptionsBefore + 1)
    await expect(page.getByTestId('health-pill-btn')).toContainText('0 err · 0 warn')
    await expect(page.getByTestId('canvas-minimap')).toHaveCount(0)
    const blankCard = page.getByTestId('blank-canvas-card')
    await expect(blankCard).toBeVisible()
    await expect(blankCard).toContainText('Start from a blank canvas')

    // Audit Blank Canvas in AMOLED Dark
    await expectNoA11yViolations(page, 'AMOLED Dark Blank Canvas')

    // Verify SQL Studio shows clean empty state
    await page.getByTestId('open-sql-studio-btn').click()
    await expect(page.getByTestId('sql-studio-empty')).toContainText('Add a table to generate SQL')
    await page.keyboard.press('Escape')

    // Switch to Light theme and audit Blank Canvas
    await page.getByTestId('header-more-btn').click()
    await page.getByTestId('theme-toggle-btn').click()
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'light')
    await expectNoA11yViolations(page, 'Light Blank Canvas')

    // Click + New Table -> empty card disappears and table opens in inline rename mode
    await page.getByTestId('blank-new-table-btn').click()
    await expect(page.getByTestId('blank-canvas-card')).toHaveCount(0)
    const renameInput = page.getByLabel('Entity table name')
    await expect(renameInput).toBeFocused()

    expect(consoleErrors).toEqual([])
    expect(pageErrors).toEqual([])
  })

  test('Domain group box resizes via corner handle, keeps header unclipped, and persists across reload', async ({
    page,
  }) => {
    const consoleErrors: string[] = []
    const pageErrors: string[] = []
    page.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(msg.text())
    })
    page.on('pageerror', (err) => pageErrors.push(err.message))

    await page.emulateMedia({ reducedMotion: 'reduce' })
    await page.goto('/')

    const group = page.getByTestId('group-node-grp-commerce-core')
    await expect(group).toBeVisible()
    const badge = group.getByTestId('group-section-badge')
    await expect(badge).toContainText('Layout & SQL section only')

    const beforeBox = await group.boundingBox()
    expect(beforeBox).not.toBeNull()
    if (!beforeBox) return

    // Click near top-left header margin to select group & reveal handles
    await group.click({ position: { x: 40, y: 18 } })
    const handle = group.getByTestId('group-resize-handle-bottom-right')
    const handleBox = await handle.boundingBox()
    expect(handleBox).not.toBeNull()
    if (!handleBox) return

    await page.mouse.move(handleBox.x + handleBox.width / 2, handleBox.y + handleBox.height / 2)
    await page.mouse.down()
    await page.mouse.move(
      handleBox.x + handleBox.width / 2 + 80,
      handleBox.y + handleBox.height / 2 + 60,
      { steps: 10 },
    )
    await page.mouse.up()

    await expect
      .poll(async () => (await group.boundingBox())?.width ?? 0)
      .toBeGreaterThan(beforeBox.width + 20)
    await expect
      .poll(async () => (await group.boundingBox())?.height ?? 0)
      .toBeGreaterThan(beforeBox.height + 15)
    const afterBox = await group.boundingBox()
    expect(afterBox).not.toBeNull()

    // Header badge remains unclipped inside group bounds
    const badgeBox = await badge.boundingBox()
    expect(badgeBox).not.toBeNull()
    if (badgeBox && afterBox) {
      expect(badgeBox.x).toBeGreaterThanOrEqual(afterBox.x)
      expect(badgeBox.x + badgeBox.width).toBeLessThanOrEqual(afterBox.x + afterBox.width)
    }

    // Reload and confirm persisted width/height from localStorage
    await page.waitForTimeout(450)
    await page.reload()
    const reloadedGroup = page.getByTestId('group-node-grp-commerce-core')
    await expect(reloadedGroup).toBeVisible()
    const persistedWidth = await reloadedGroup.evaluate(
      (el) => el.closest<HTMLElement>('.vue-flow__node')?.style.width ?? '',
    )
    expect(Number.parseFloat(persistedWidth)).toBeGreaterThan(1128)

    expect(consoleErrors).toEqual([])
    expect(pageErrors).toEqual([])
  })

  test('AMOLED pure black chrome, no raw JS text, Interactive Tutorial flow, and WCAG 2.2 AA in dark & light', async ({
    page,
  }) => {
    const consoleErrors: string[] = []
    const pageErrors: string[] = []
    page.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(msg.text())
    })
    page.on('pageerror', (err) => pageErrors.push(err.message))

    await page.emulateMedia({ reducedMotion: 'reduce' })
    await page.goto('/')

    // Verify true AMOLED rgb(0, 0, 0) on canvas, header, right rail, and bottom-left zoom capsule
    const chromeColors = await page.evaluate(() => {
      const bg = (sel: string) => {
        const el = document.querySelector(sel)
        return el ? getComputedStyle(el).backgroundColor : ''
      }
      return {
        canvas: bg('[data-testid="canvas-root"]'),
        header: bg('[data-testid="studio-header"]'),
        rail: bg('aside[aria-label="Right modeling rail"]'),
        capsule: bg('[data-testid="bottom-zoom-capsule"]'),
      }
    })
    expect(chromeColors).toEqual({
      canvas: 'rgb(0, 0, 0)',
      header: 'rgb(0, 0, 0)',
      rail: 'rgb(0, 0, 0)',
      capsule: 'rgb(0, 0, 0)',
    })

    // Confirm zero raw JS text and zero entity_6 on cards
    await expect(page.getByText('function handleAddColumn')).toHaveCount(0)
    await expect(page.getByText('entity_6')).toHaveCount(0)

    // Open ? Editor Guide -> Open Full Interactive Tutorial
    await page.getByTestId('taskbar-tab-guide').click()
    await page.getByTestId('open-tutorial-from-guide').click()
    await expect(page.getByTestId('tutorial-view')).toBeVisible()
    await expect(page.getByText('Master Relational Database Design —')).toBeVisible()

    // Audit Tutorial in AMOLED Dark
    await expectNoA11yViolations(page, 'AMOLED Dark TutorialView')

    // Click a Control Map zone and confirm detail card updates
    await page.getByTestId('control-zone-rail-edit').click()
    await expect(page.getByTestId('control-detail-title')).toContainText('Edit (Inspector) Tab')

    // Ch 4 Playground: click M:N and CASCADE -> junction preview & SQL appear
    await page.getByTestId('pg-card-M:N').click()
    await page.getByTestId('pg-delete-CASCADE').click()
    await expect(page.getByTestId('pg-junction-preview')).toBeVisible()
    await expect(page.getByTestId('pg-sql-preview')).toContainText('ON DELETE CASCADE')

    // Ch 5: toggle Violation on Key constraint card
    await page.getByTestId('constraint-violation-key').click()
    await expect(page.getByTestId('constraint-diagnostic-key')).toBeVisible()

    // Switch Tutorial to Light theme and run axe-core WCAG 2.2 AA
    await page.getByTestId('tutorial-theme-toggle').click()
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'light')
    await expectNoA11yViolations(page, 'Light TutorialView')

    // Launch Blank Canvas -> opens empty Studio
    await page.getByTestId('hero-launch-blank').click()
    await expect(page.getByTestId('blank-canvas-card')).toBeVisible()

    expect(consoleErrors).toEqual([])
    expect(pageErrors).toEqual([])
  })
})
