import { Body, Controller, Get, Param, Patch, Put } from '@nestjs/common';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsInt,
  IsOptional,
  IsString,
  Length,
  Matches,
  Max,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';
import { AuthUser, CurrentUser, Public } from '../common/auth.decorators';
import { ProfilesService } from './users.service';

const YM = /^\d{4}-(0[1-9]|1[0-2])$/;

class UpdateMeDto {
  @IsOptional() @IsString() @Length(2, 80) name?: string;
  @IsOptional() @IsString() @MaxLength(120) headline?: string | null;
  @IsOptional() @IsString() @MaxLength(2600) about?: string | null;
  @IsOptional() @IsString() @MaxLength(60) city?: string | null;
  @IsOptional() @IsString() @Matches(/^[+0-9 -]{0,20}$/) phone?: string | null;
  @IsOptional() @IsBoolean() showPhone?: boolean;
  @IsOptional() @IsString() avatarFileId?: string | null;
  @IsOptional() @IsString() coverFileId?: string | null;
  @IsOptional()
  @IsString()
  @Matches(/^[a-z0-9-]{3,40}$/, { message: 'Profile link: 3–40 lowercase letters, numbers or dashes' })
  handle?: string;
}

class ExperienceDto {
  @IsString() @Length(2, 100) title: string;
  @IsString() @Length(2, 120) organization: string;
  @IsOptional() @IsString() @MaxLength(80) location?: string;
  @Matches(YM, { message: 'Dates are YYYY-MM' }) startDate: string;
  @IsOptional() @Matches(YM, { message: 'Dates are YYYY-MM' }) endDate?: string | null;
  @IsOptional() @IsBoolean() current?: boolean;
  @IsOptional() @IsString() @MaxLength(2000) description?: string;
}
class ExperiencesDto {
  @IsArray() @ArrayMaxSize(30) @ValidateNested({ each: true }) @Type(() => ExperienceDto) items: ExperienceDto[];
}

class EducationDto {
  @IsString() @Length(2, 140) school: string;
  @IsOptional() @IsString() @MaxLength(100) degree?: string;
  @IsOptional() @IsString() @MaxLength(100) field?: string;
  @IsOptional() @IsInt() @Min(1950) @Max(2100) startYear?: number;
  @IsOptional() @IsInt() @Min(1950) @Max(2100) endYear?: number;
  @IsOptional() @IsString() @MaxLength(1000) description?: string;
}
class EducationsDto {
  @IsArray() @ArrayMaxSize(20) @ValidateNested({ each: true }) @Type(() => EducationDto) items: EducationDto[];
}

@Controller()
export class UsersController {
  constructor(private readonly profiles: ProfilesService) {}

  @Patch('me')
  updateMe(@CurrentUser() user: AuthUser, @Body() dto: UpdateMeDto) {
    return this.profiles.updateMe(user.id, dto);
  }

  @Put('me/experiences')
  setExperiences(@CurrentUser() user: AuthUser, @Body() dto: ExperiencesDto) {
    return this.profiles.setExperiences(user.id, dto.items);
  }

  @Put('me/educations')
  setEducations(@CurrentUser() user: AuthUser, @Body() dto: EducationsDto) {
    return this.profiles.setEducations(user.id, dto.items);
  }

  @Public()
  @Get('profiles/:handle')
  profile(@CurrentUser() user: AuthUser | undefined, @Param('handle') handle: string) {
    return this.profiles.profile(user, handle);
  }

  @Public()
  @Get('public/specialties')
  specialties() {
    return this.profiles.specialties();
  }

  @Public()
  @Get('public/sitemap')
  sitemap() {
    return this.profiles.sitemap();
  }
}
