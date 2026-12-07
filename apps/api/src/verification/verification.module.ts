import { Body, Controller, Get, Module, Post } from '@nestjs/common';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsIn,
  IsOptional,
  IsString,
  Length,
  ValidateNested,
} from 'class-validator';
import { AuthUser, CurrentUser, Public } from '../common/auth.decorators';
import { COUNCILS, VerificationService } from './verification.service';

const PROFESSIONS = [
  'DOCTOR',
  'DENTIST',
  'NURSE',
  'PHARMACIST',
  'PHYSIOTHERAPIST',
  'PSYCHOLOGIST',
  'STUDENT',
  'OTHER',
] as const;
const DOC_KINDS = ['LICENSE', 'DEGREE', 'CNIC_FRONT', 'CNIC_BACK', 'SELFIE', 'STUDENT_ID', 'OTHER'] as const;

class DocDto {
  @IsIn(DOC_KINDS as unknown as string[]) kind: (typeof DOC_KINDS)[number];
  @IsString() fileId: string;
}

class SubmitDto {
  @IsIn(PROFESSIONS as unknown as string[]) profession: (typeof PROFESSIONS)[number];
  @IsString() @Length(2, 20) council: string;
  @IsString() @Length(2, 40) registrationNo: string;
  @IsOptional() @IsString() specialtyId?: string;
  @IsString() @Length(3, 80) fullName: string;
  @IsArray()
  @ArrayMinSize(3)
  @ArrayMaxSize(8)
  @ValidateNested({ each: true })
  @Type(() => DocDto)
  documents: DocDto[];
}

@Controller('verification')
export class VerificationController {
  constructor(private readonly service: VerificationService) {}

  @Public()
  @Get('councils')
  councils() {
    return COUNCILS;
  }

  @Get('me')
  mine(@CurrentUser() user: AuthUser) {
    return this.service.mine(user.id).then((r) => r ?? null);
  }

  @Post()
  submit(@CurrentUser() user: AuthUser, @Body() dto: SubmitDto) {
    return this.service.submit(user.id, dto);
  }
}

@Module({
  controllers: [VerificationController],
  providers: [VerificationService],
  exports: [VerificationService],
})
export class VerificationModule {}
