import { Body, Controller, Get, HttpCode, Param, Post } from '@nestjs/common';
import { idSchema, type UserSummary } from '@heart-iot/contracts';
import {
  readNotificationsSchema,
  type ReadNotificationsInput,
} from '@heart-iot/contracts/notifications';
import { CurrentUser } from '../auth/auth.decorators';
import { ZodValidationPipe } from '../common/zod-validation.pipe';
import { NotificationService } from './notifications.service';

@Controller('notifications')
export class NotificationsController {
  constructor(private readonly notifications: NotificationService) {}

  @Get()
  list(@CurrentUser() user: UserSummary) {
    return this.notifications.listNotifications(user.id);
  }

  /** POST /notifications/read — đánh dấu nhiều thông báo đang hiện; id không thuộc mình bị bỏ qua. */
  @Post('read')
  @HttpCode(204)
  async readMany(
    @CurrentUser() user: UserSummary,
    @Body(new ZodValidationPipe(readNotificationsSchema)) body: ReadNotificationsInput,
  ): Promise<void> {
    await this.notifications.markManyRead(user.id, body.ids);
  }

  @Post(':id/read')
  @HttpCode(204)
  async read(
    @CurrentUser() user: UserSummary,
    @Param('id', new ZodValidationPipe(idSchema)) notificationId: string,
  ): Promise<void> {
    await this.notifications.markRead(user.id, notificationId);
  }
}
