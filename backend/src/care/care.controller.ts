import { Body, Controller, Delete, Get, HttpCode, Param, Patch, Post } from '@nestjs/common';
import { idSchema, type UserSummary } from '@heart-iot/contracts';
import {
  acceptInvitationSchema,
  createInvitationSchema,
  invitationTokenSchema,
  updateCareLinkSchema,
  updateInvitationSchema,
  type AcceptInvitationInput,
  type CreateInvitationInput,
  type UpdateCareLinkInput,
  type UpdateInvitationInput,
} from '@heart-iot/contracts/care';
import { ZodValidationPipe } from '../common/zod-validation.pipe';
import { CurrentUser, Public } from '../auth/auth.decorators';
import { CareService } from './care.service';

@Controller()
export class CareController {
  constructor(private readonly service: CareService) {}

  @Post('subjects/:id/invitations')
  createInvitation(
    @CurrentUser() user: UserSummary,
    @Param('id', new ZodValidationPipe(idSchema)) subjectId: string,
    @Body(new ZodValidationPipe(createInvitationSchema)) body: CreateInvitationInput,
  ) {
    return this.service.createInvitation(user, subjectId, body);
  }

  @Get('subjects/:id/invitations')
  listInvitations(
    @CurrentUser() user: UserSummary,
    @Param('id', new ZodValidationPipe(idSchema)) subjectId: string,
  ) {
    return this.service.listInvitations(user, subjectId);
  }

  @Patch('subjects/:id/invitations/:invitationId')
  updateInvitation(
    @CurrentUser() user: UserSummary,
    @Param('id', new ZodValidationPipe(idSchema)) subjectId: string,
    @Param('invitationId', new ZodValidationPipe(idSchema)) invitationId: string,
    @Body(new ZodValidationPipe(updateInvitationSchema)) body: UpdateInvitationInput,
  ) {
    return this.service.updateInvitation(user, subjectId, invitationId, body);
  }

  @Delete('subjects/:id/invitations/:invitationId')
  @HttpCode(204)
  async cancelInvitation(
    @CurrentUser() user: UserSummary,
    @Param('id', new ZodValidationPipe(idSchema)) subjectId: string,
    @Param('invitationId', new ZodValidationPipe(idSchema)) invitationId: string,
  ): Promise<void> {
    await this.service.cancelInvitation(user, subjectId, invitationId);
  }

  @Public()
  @Get('invitations/:token')
  getPublicInvitation(@Param('token', new ZodValidationPipe(invitationTokenSchema)) token: string) {
    return this.service.getPublicInvitation(token);
  }

  @Post('invitations/:token/accept')
  acceptInvitation(
    @CurrentUser() user: UserSummary,
    @Param('token', new ZodValidationPipe(invitationTokenSchema)) token: string,
    @Body(new ZodValidationPipe(acceptInvitationSchema)) body: AcceptInvitationInput,
  ) {
    return this.service.acceptInvitation(user, token, body);
  }

  @Get('subjects/:id/care-links')
  listCareLinks(
    @CurrentUser() user: UserSummary,
    @Param('id', new ZodValidationPipe(idSchema)) subjectId: string,
  ) {
    return this.service.listCareLinks(user, subjectId);
  }

  @Patch('subjects/:id/care-links/:linkId')
  updateCareLink(
    @CurrentUser() user: UserSummary,
    @Param('id', new ZodValidationPipe(idSchema)) subjectId: string,
    @Param('linkId', new ZodValidationPipe(idSchema)) linkId: string,
    @Body(new ZodValidationPipe(updateCareLinkSchema)) body: UpdateCareLinkInput,
  ) {
    return this.service.updateCareLink(user, subjectId, linkId, body);
  }

  @Delete('subjects/:id/care-links/:linkId')
  @HttpCode(204)
  async revokeCareLink(
    @CurrentUser() user: UserSummary,
    @Param('id', new ZodValidationPipe(idSchema)) subjectId: string,
    @Param('linkId', new ZodValidationPipe(idSchema)) linkId: string,
  ): Promise<void> {
    await this.service.revokeCareLink(user, subjectId, linkId);
  }
}
