import { Module } from '@nestjs/common';
import { CareController } from './care.controller';
import { CareService } from './care.service';
import { LinkPermissionsService } from './link-permissions.service';
import { PermissionRequestsController } from './permission-requests.controller';
import { PermissionRequestsService } from './permission-requests.service';

@Module({
  controllers: [CareController, PermissionRequestsController],
  providers: [CareService, LinkPermissionsService, PermissionRequestsService],
})
export class CareModule {}
