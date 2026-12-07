import { test, expect } from "@playwright/test";
import { delay, randomize } from "./utils";
import { PaymentTypes } from "./types";
import { createApiClient, apiDefaultHeaders } from "./api"
import { createEasyCreditPayment } from "easycredit-playwright-payment";

export const { goThroughPaymentPage } = createEasyCreditPayment({
  returnUrlPattern: /checkout\/confirm/i,
  fallbackReturnUrl: "/payment_easycredit/return",
});

export const goToProduct = async (page, sku = "regular") => {
  await test.step(`Go to product (sku: ${sku}}`, async () => {
    await page.goto(`search?sSearch=${sku}`);
  });
};

export const addCurrentProductToCart = async (page) => {
  await page.getByRole("button", { name: "In den Warenkorb" }).first().click();
  await page.waitForResponse(/checkout\/ajaxAddArticleCart/);

  await expect(page.locator(".ajax--cart .alert")).toContainText(
    'Der Artikel wurde erfolgreich in den Warenkorb gelegt'
  );
};

export const selectAndProceed = async ({
  page,
  paymentType,
}: {
  page: any;
  paymentType: PaymentTypes;
}) => {
  await test.step(`Start standard checkout (${paymentType})`, async () => {
    if (paymentType === PaymentTypes.INSTALLMENT) {
      await page
        .locator("easycredit-checkout-label[payment-type=INSTALLMENT]")
        .click();
      await page.getByRole("button", { name: "Weiter zu easyCredit-Ratenkauf" }).click();
      return;
    }
    if (paymentType === PaymentTypes.BILL) {
      await page.locator("easycredit-checkout-label[payment-type=BILL]").click();
      await page
        .getByRole("button", { name: "auf Rechnung zahlen" })
        .click();
      return;
    }
  });
};

export const startExpress = async ({
  page,
  paymentType,
}: {
  page: any;
  paymentType: PaymentTypes;
}) => {
  await test.step(`Start express checkout (${paymentType})`, async () => {
    if (paymentType === PaymentTypes.INSTALLMENT) {
      await page.locator("button").filter({ hasText: "in Raten" }).click();
      await page.getByText("Akzeptieren", { exact: true }).click();
    }
    if (paymentType === PaymentTypes.BILL) {
      await page.locator("button").filter({ hasText: "auf Rechnung zahlen" }).click();
      await page.getByText("Akzeptieren", { exact: true }).click();
    }
  });
};

export const fillCheckout = async (page, isCompany = false) => {
  await test.step("Fill out standard checkout", async () => {
    const register = await page.locator("#registration");
    await register
      .locator("#register_personal_customer_type")
      .selectOption(isCompany ? "Firma" : "Privatkunde");
    if (isCompany) {
      await register.getByRole("textbox", { name: "Firma" }).fill("Firma");
    }
    await register.locator("#salutation").selectOption({ index: 1 });

    await register
      .getByRole("textbox", { name: "Vorname" })
      .fill(randomize("Ralf"));
    await register.getByRole("textbox", { name: "Nachname" }).fill("Ratenkauf");

    await register.locator("#register_personal_skipLogin").click();
    await register
      .getByRole("textbox", { name: /E-Mail/ })
      .fill("test@email.com");

    await register
      .getByRole("textbox", { name: /Straße/ })
      .fill("Beuthener Str. 25");

    await register.getByRole("textbox", { name: "PLZ" }).fill("90402");
    await register.getByRole("textbox", { name: "Ort" }).fill("Nürnberg");

    await register.getByRole("button", { name: "Weiter" }).click();
  });
};

export const confirmOrder = async ({
  page,
  paymentType,
}: {
  page: any;
  paymentType: PaymentTypes;
}) => {
  await test.step(`Confirm order`, async () => {
    await expect(page.locator(".payment--description")).toContainText(
      paymentType === PaymentTypes.INSTALLMENT ? "Ratenkauf" : "Rechnung"
    );

    if (paymentType === PaymentTypes.INSTALLMENT) {
      await expect
        .soft(page.locator(".product--table"))
        .toContainText("Zinsen für Ratenzahlung");
    } else {
      await expect
        .soft(page.locator(".product--table"))
        .not.toContainText("Zinsen für Ratenzahlung");
    }

    /* Confirm Page */
    await page.locator("#sAGB").check();
    await page
      .getByRole("button", { name: "Zahlungspflichtig bestellen" })
      .click();

    /* Success Page */
    await expect(
      page.getByText("Vielen Dank für Ihre Bestellung")
    ).toBeVisible();

    if (paymentType === PaymentTypes.INSTALLMENT) {
      const textContent = await page.locator('.finish--details').textContent();
      const orderNumber = textContent.match(/Bestellnummer: (\d+)/)[1];

      const apiClient = await createApiClient();
      const orderResponse = await apiClient
        .get(`/api/orders/${orderNumber}?useNumberAsId=true`, {
          headers: apiDefaultHeaders,
        });
      const order = await orderResponse.json()
      console.log(order)
      await expect(
        order.data.details.filter(
          (pos) => pos.articleNumber === "sw-payment-ec-interest"
        ),
        "Interest should be removed after order (default setting)"
      ).toHaveLength(0);
    }
  });
};

export const checkAddressInvalidation = async (page) => {
  await test.step("Check if an address change invalidates payment", async () => {
    await page.waitForURL("**/checkout/confirm");

    await page.getByText("Adresse ändern").click();

    await page
      .locator(".address-editor--body")
      .getByRole("textbox", { name: /Straße/ })
      .fill("Beuthener Str. 24");

    await delay(1000);

    await page.getByText("Adresse speichern", { exact: true }).click();

    await expect(page.locator(".alert")).toContainText(
      "Die Adresse hat sich geändert."
    );
  });
};

export const checkAmountInvalidation = async (page) => {
  await test.step("Check if an amount change invalidates payment", async () => {
    await expect(
      page.locator(".steps--container").getByText("Prüfen und Bestellen")
    ).toBeVisible();

    await page.locator('[name="sQuantity"]').first().selectOption("2");
    await page.waitForResponse(
      /checkout\/changeQuantity\/sTargetAction\/confirm/
    );

    await expect(page.locator(".alert")).toContainText(
      "Der Bestellwert hat sich geändert."
    );
  });
};
