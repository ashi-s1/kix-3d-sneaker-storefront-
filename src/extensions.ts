import { app } from '@wix/astro/builders';

import posthogOrderPaid from './extensions/backend/events/posthog-order-paid/posthog-order-paid.extension.ts';

export default app().use(posthogOrderPaid);