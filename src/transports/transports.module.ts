import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { NotificationsModule } from '../notifications/notifications.module';
import { Referrals } from '../referrals/referrals.entity';
import { Users } from '../users/users.entity';
import { TransportRequests } from './transport-requests.entity';
import { TransportStatusHistory } from './transport-status-history.entity';
import { TransportsController } from './transports.controller';
import { TransportsService } from './transports.service';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      TransportRequests,
      TransportStatusHistory,
      Referrals,
      Users,
    ]),
    NotificationsModule,
  ],
  controllers: [TransportsController],
  providers: [TransportsService],
  exports: [TransportsService, TypeOrmModule],
})
export class TransportsModule {}
