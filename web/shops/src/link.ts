// The link that asks a VOW wallet for a payment. The same as in skills/vow-pay/SKILL.md and docs/USE_VOW.md.
const WALLET = import.meta.env.VITE_WALLET_URL as string;
export const linkFor = (request: object) =>
  `${WALLET}/#request=${btoa(JSON.stringify(request)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "")}`;
