import { Body, Controller, Delete, Get, HttpCode, Param, Post } from '@nestjs/common';
import { idSchema, type UserSummary } from '@heart-iot/contracts';
import {
  createPermissionRequestSchema,
  decidePermissionRequestSchema,
  type CreatePermissionRequestInput,
  type DecidePermissionRequestInput,
} from '@heart-iot/contracts/care';
import { CurrentUser } from '../auth/auth.decorators';
import { ZodValidationPipe } from '../common/zod-validation.pipe';
import { PermissionRequestsService } from './permission-requests.service';

@Controller('subjects/:id/permission-requests')
export class PermissionRequestsController {
  constructor(private readonly service: PermissionRequestsService) {}

  @Get()
  list(
    @CurrentUser() user: UserSummary,
    @Param('id', new ZodValidationPipe(idSchema)) subjectId: string,
  ) {
    return this.service.list(user, subjectId);
  }

  @Post()
  create(
    @CurrentUser() user: UserSummary,
    @Param('id', new ZodValidationPipe(idSchema)) subjectId: string,
    @Body(new ZodValidationPipe(createPermissionRequestSchema)) body: CreatePermissionRequestInput,
  ) {
    return this.service.create(user, subjectId, body);
  }

  @Post(':requestId/decision')
  @HttpCode(200)
  decide(
    @CurrentUser() user: UserSummary,
    @Param('id', new ZodValidationPipe(idSchema)) subjectId: string,
    @Param('requestId', new ZodValidationPipe(idSchema)) requestId: string,
    @Body(new ZodValidationPipe(decidePermissionRequestSchema)) body: DecidePermissionRequestInput,
  ) {
    return this.service.decide(user, subjectId, requestId, body);
  }

  @Delete(':requestId')
  @HttpCode(204)
  async withdraw(
    @CurrentUser() user: UserSummary,
    @Param('id', new ZodValidationPipe(idSchema)) subjectId: string,
    @Param('requestId', new ZodValidationPipe(idSchema)) requestId: string,
  ): Promise<void> {
    await this.service.withdraw(user, subjectId, requestId);
  }
}
