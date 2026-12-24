import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { BookingsModule } from '../bookings/bookings.module.js';
import { VenuesModule } from '../venues/venues.module.js';
import { AdminController } from './admin.controller.js';
import { AdminVenuesService } from './admin-venues.service.js';
import { BlocksService } from './blocks.service.js';

@Module({
  imports: [AuthModule, VenuesModule, BookingsModule],
  controllers: [AdminController],
  providers: [AdminVenuesService, BlocksService],
})
export class AdminModule {}
