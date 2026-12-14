import { Module } from '@nestjs/common';
import { SchedulingModule } from '../scheduling/scheduling.module';
import { AuthController } from './auth/auth.controller';
import { AuthService } from './auth/auth.service';
import { UserDetailsServiceImpl } from './auth/user-details.service';
import { BookingController } from './booking/booking.controller';
import { BookingService } from './booking/booking.service';
import { ChatBotController } from './chatbot/chatbot.controller';
import { ChatBotService } from './chatbot/chatbot.service';
import { AdminCheckinController } from './checkin/admin-checkin.controller';
import { CheckinController } from './checkin/checkin.controller';
import { CheckinService } from './checkin/checkin.service';
import { AdminRefundController } from './payment/admin-refund.controller';
import { PaymentController } from './payment/payment.controller';
import { PaymentService } from './payment/payment.service';
import { RefundService } from './payment/refund.service';
import { SepayController } from './payment/sepay.controller';
import { SepayService } from './payment/sepay.service';
import { MeController } from './user/me.controller';
import { MfaController } from './user/mfa.controller';
import { MfaService } from './user/mfa.service';
import { UserController } from './user/user.controller';
import { UserService } from './user/user.service';

/** ACCOUNT group: auth, users, bookings, payment (VNPay, SePay bank transfer), refunds (admin), counter check-in, chatbot. */
@Module({
  imports: [SchedulingModule], // TicketPriceService: server-side ticket pricing in PaymentService (OWASP A06-1)
  controllers: [AuthController, UserController, MeController, MfaController, BookingController, PaymentController, SepayController, AdminRefundController, ChatBotController,
    CheckinController, AdminCheckinController],
  providers: [AuthService, UserDetailsServiceImpl, UserService, MfaService, BookingService, PaymentService, SepayService, RefundService, ChatBotService, CheckinService],
})
export class AccountModule {}
