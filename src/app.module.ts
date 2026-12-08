import { Module } from '@nestjs/common';
import { AppController } from './app.controller.js';
import { AppService } from './app.service.js';
import { PrismaModule } from './prisma/prisma.module.js';
import { OrdersModule } from './modules/orders/orders.module.js';
import { ProductsModule } from './modules/products/products.module.js';
import { PaymentsModule } from './modules/payments/payments.module.js';
import { StripeModule } from './modules/payments/providers/stripe/stripe.module.js';
import { WebhooksModule } from './modules/payments/webhooks/webhooks.module.js';

@Module({
  imports: [
    PrismaModule,
    ProductsModule,
    OrdersModule,
    StripeModule,
    PaymentsModule,
    WebhooksModule,
  ],
  controllers: [AppController],
  providers: [AppService],
})
export class AppModule {}
