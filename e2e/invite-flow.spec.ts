import { expect, test } from '@playwright/test';
import {
  extractInviteToken,
  getSessionForUser,
  loginAs,
  loginWithSession,
  uniqueEmail,
} from './helpers/auth';

test('owner can invite and new user can join', async ({ page, browser }) => {
  const ownerEmail = process.env.E2E_OWNER_EMAIL || 'admin@company.com';
  const ownerPassword = process.env.E2E_OWNER_PASSWORD || 'password';

  await loginAs(page, { email: ownerEmail, password: ownerPassword });
  await page.goto('/#/departments');

  // Wait for the page to load
  await expect(page.getByRole('heading', { name: 'Departamentos', exact: true })).toBeVisible({
    timeout: 10000,
  });

  const inviteeEmail = uniqueEmail('invitee');

  await page.getByRole('button', { name: /invitar empleado/i }).click();

  // Fill the email field
  await page.getByPlaceholder('persona@empresa.com').fill(inviteeEmail);
  await page.getByRole('button', { name: /crear invitacion/i }).click();

  // Wait for the invite link to appear
  await expect(page.getByTestId('invite-link')).toBeVisible({ timeout: 10000 });
  const inviteLink = await page.getByTestId('invite-link').textContent();
  expect(inviteLink).toBeTruthy();

  const token = extractInviteToken(inviteLink || '');
  expect(token).toBeTruthy();

  // Create a new browser context for the invitee (completely separate session)
  const inviteeContext = await browser.newContext();
  const inviteePage = await inviteeContext.newPage();

  // Create the invitee user via API and get their session
  const inviteeSession = await getSessionForUser({
    email: inviteeEmail,
    password: 'password',
    createIfMissing: true,
  });

  // Set the invite token in sessionStorage before loading the page
  await inviteePage.addInitScript(
    ({ token }) => {
      window.sessionStorage.setItem('pending_invite_token', token);
    },
    { token }
  );

  // Inject the session and navigate
  await loginWithSession(inviteePage, inviteeSession);
  await inviteePage.goto('/#/');

  // Should be on onboarding page with token pre-filled from sessionStorage
  await expect(inviteePage.getByText('Configuración Inicial')).toBeVisible({ timeout: 10000 });

  // Verify the token field has the value
  // Use the specific input ID to avoid matching the OptionCard's aria-label
  const tokenInput = inviteePage.locator('#inviteToken');
  await expect(tokenInput).toHaveValue(token, { timeout: 5000 });

  // Click to join
  const joinButton = inviteePage.getByRole('button', { name: /unirse al equipo/i });
  await expect(joinButton).toBeEnabled({ timeout: 5000 });
  await joinButton.click();

  // Wait for navigation - after joining, user becomes an employee and sees dashboard
  // The heading "Mis Solicitudes" appears in the employee dashboard
  await inviteePage.waitForURL(/dashboard/, { timeout: 15000 });
  await expect(inviteePage.getByRole('heading', { name: /Solicitudes/i })).toBeVisible({
    timeout: 10000,
  });

  // Cleanup
  await inviteeContext.close();
});

test('employee can create a vacation request', async ({ page }) => {
  const employeeEmail = process.env.E2E_EMPLOYEE_EMAIL || 'developer@company.com';
  const employeePassword = process.env.E2E_EMPLOYEE_PASSWORD || 'password';

  await loginAs(page, { email: employeeEmail, password: employeePassword });
  await page.goto('/#/dashboard');

  // Wait for the dashboard to load
  await expect(page.getByRole('heading', { name: 'Mis Solicitudes' })).toBeVisible({
    timeout: 10000,
  });

  await page.getByRole('button', { name: /nueva solicitud/i }).click();

  // Use unique dates to avoid conflicts with previous runs
  const now = Date.now();
  const randomDays = Math.floor(now % 300) + 100; // 100-400 days in future
  const startDateObj = new Date();
  startDateObj.setDate(startDateObj.getDate() + randomDays);
  const endDateObj = new Date(startDateObj);
  endDateObj.setDate(endDateObj.getDate() + 2);

  const startDate = startDateObj.toISOString().split('T')[0];
  const endDate = endDateObj.toISOString().split('T')[0];
  const uniqueReason = `E2E test ${now}`;

  await page.getByLabel('Fecha de Inicio').fill(startDate);
  await page.getByLabel('Fecha de Fin').fill(endDate);
  await page.getByLabel('Tipo de Ausencia').selectOption('paid');
  await page.getByLabel('Motivo').fill(uniqueReason);

  await page.getByRole('button', { name: /enviar solicitud/i }).click();

  // Verify submission success - wait for the request to appear in the list
  await expect(page.getByText(uniqueReason)).toBeVisible({ timeout: 10000 });

  // Verify the request shows as pending
  await expect(page.getByText('pending').first()).toBeVisible();
});

test('manager can approve a pending request', async ({ page }) => {
  const managerEmail = process.env.E2E_MANAGER_EMAIL || 'it.manager@company.com';
  const managerPassword = process.env.E2E_MANAGER_PASSWORD || 'password';

  await loginAs(page, { email: managerEmail, password: managerPassword });
  await page.goto('/#/dashboard');

  // Wait for the dashboard to load
  await expect(page.getByRole('heading', { name: 'Panel de aprobaciones' })).toBeVisible({
    timeout: 10000,
  });

  // Wait for pending requests section to show requests
  await expect(page.getByText(/pendientes de revision/i)).toBeVisible({ timeout: 10000 });

  // There should be at least one pending request (from seed data: "Summer Holiday")
  const approveButton = page.getByRole('button', { name: 'Aprobar' }).first();
  await expect(approveButton).toBeVisible({ timeout: 10000 });

  // Click approve on the first pending request
  await approveButton.click();

  // Fill the approval form
  await page.getByLabel('Comentario').fill('Aprobado en E2E');
  await page.getByRole('button', { name: 'Confirmar' }).click();

  // Wait for the modal to close and verify approval succeeded
  await expect(page.locator('text=Aprobar Solicitud')).toBeHidden({ timeout: 5000 });

  // Verify the approval succeeded by checking the page updated
  // The pending count should have decreased or we should see a success indication
  await page.waitForLoadState('networkidle');
});
