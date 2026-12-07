import { Module } from '@nestjs/common';
import { UsersController } from './users.controller';
import { ProfilesService } from './users.service';

@Module({
  controllers: [UsersController],
  providers: [ProfilesService],
  exports: [ProfilesService],
})
export class UsersModule {}
