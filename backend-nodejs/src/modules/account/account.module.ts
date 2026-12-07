import { Module } from '@nestjs/common';
import { SchedulingModule } from '../scheduling/scheduling.module';
import { AuthController } from './auth/auth.controller';
import { AuthService } from './auth/auth.service';
import { UserDetailsServiceImpl } from './auth/user-details.service';
import { BookingController } from './booking/booking.controller';
import { BookingService } from './booking/booking.service';
import { ChatBotController } from './chatbot/chatbot.controller';
import { ChatBotService } from './chatbot/chatbot.service';
import { PaymentController } from './payment/payment.controller';
import { PaymentService } from './payment/payment.service';
import { MeController } from './user/me.controller';
import { UserController } from './user/user.controller';
import { UserService } from './user/user.service';

/** ACCOUNT group: auth, users, bookings, payment (VNPay), chatbot. */
@Module({
  imports: [SchedulingModule], // TicketPriceService: server-side ticket pricing in PaymentService (OWASP A06-1)
  controllers: [AuthController, UserController, MeController, BookingController, PaymentController, ChatBotController],
  providers: [AuthService, UserDetailsServiceImpl, UserService, BookingService, PaymentService, ChatBotService],
})
export class AccountModule {}
