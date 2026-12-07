import { Body, Controller, Delete, Get, HttpCode, Module, Param, Patch, Post, Put, Query } from '@nestjs/common';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsIn,
  IsOptional,
  IsString,
  Length,
  MaxLength,
  ValidateNested,
} from 'class-validator';
import { AuthUser, CurrentUser, Public } from '../common/auth.decorators';
import { FilesModule } from '../files/files.controller';
import { FeedFilter, FeedSort, PostsService } from './posts.service';

const FILTERS = ['ALL', 'GENERAL', 'SPECIALTY', 'HCP', 'FOLLOWING'];

class CaseDataDto {
  @IsOptional() @IsString() @MaxLength(20) ageBand?: string;
  @IsOptional() @IsIn(['MALE', 'FEMALE', 'OTHER']) sex?: 'MALE' | 'FEMALE' | 'OTHER';
  @IsOptional() @IsString() @MaxLength(4000) history?: string;
  @IsOptional() @IsString() @MaxLength(4000) findings?: string;
  @IsString() @Length(5, 1000) question: string;
}

class PostDto {
  @IsString() @Length(1, 5000) body: string;
  @IsOptional() @IsIn(['POST', 'CASE']) kind?: 'POST' | 'CASE';
  @IsOptional() @IsIn(['EVERYONE', 'HCP', 'SPECIALTY']) audience?: 'EVERYONE' | 'HCP' | 'SPECIALTY';
  @IsOptional() @IsString() specialtyId?: string;
  @IsOptional() @IsString() groupId?: string;
  @IsOptional() @IsArray() @ArrayMaxSize(10) @IsString({ each: true }) mediaIds?: string[];
  @IsOptional() @ValidateNested() @Type(() => CaseDataDto) caseData?: CaseDataDto;
  @IsOptional() @IsBoolean() consent?: boolean;
}
class EditDto {
  @IsString() @Length(1, 5000) body: string;
}
class RepostDto {
  @IsOptional() @IsString() @MaxLength(3000) body?: string;
}
class ReactDto {
  @IsIn(['LIKE', 'INSIGHTFUL', 'SUPPORT']) type: 'LIKE' | 'INSIGHTFUL' | 'SUPPORT';
}
class CommentDto {
  @IsString() @Length(1, 2000) body: string;
  @IsOptional() @IsString() parentId?: string;
}
class PrefsDto {
  @IsOptional() @IsIn(FILTERS) filter?: FeedFilter;
  @IsOptional() @IsIn(['TOP', 'LATEST']) sort?: FeedSort;
  @IsOptional() @IsArray() @ArrayMaxSize(10) @IsString({ each: true }) followedSpecialtyIds?: string[];
}

@Controller()
export class PostsController {
  constructor(private readonly posts: PostsService) {}

  @Get('feed')
  feed(
    @CurrentUser() user: AuthUser,
    @Query('filter') filter?: FeedFilter,
    @Query('sort') sort?: FeedSort,
    @Query('cursor') cursor?: string,
    @Query('groupId') groupId?: string,
    @Query('tag') tag?: string,
  ) {
    return this.posts.feed(user, {
      filter: FILTERS.includes(filter ?? '') ? filter : undefined,
      sort: sort === 'LATEST' || sort === 'TOP' ? sort : undefined,
      cursor,
      groupId,
      tag,
    });
  }

  @Put('feed/preferences')
  prefs(@CurrentUser() user: AuthUser, @Body() dto: PrefsDto) {
    return this.posts.setPreferences(user, dto);
  }

  @Public()
  @Get('trending')
  trending(@CurrentUser() user?: AuthUser) {
    return this.posts.trending(user);
  }

  @Post('posts')
  create(@CurrentUser() user: AuthUser, @Body() dto: PostDto) {
    return this.posts.create(user, dto);
  }

  @Public()
  @Get('posts/:id')
  one(@CurrentUser() user: AuthUser | undefined, @Param('id') id: string) {
    return this.posts.one(user, id);
  }

  @Patch('posts/:id')
  edit(@CurrentUser() user: AuthUser, @Param('id') id: string, @Body() dto: EditDto) {
    return this.posts.edit(user, id, dto.body);
  }

  @Delete('posts/:id')
  remove(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.posts.remove(user, id);
  }

  @Post('posts/:id/repost')
  repost(@CurrentUser() user: AuthUser, @Param('id') id: string, @Body() dto: RepostDto) {
    return this.posts.repost(user, id, dto.body);
  }

  @Post('posts/:id/react')
  @HttpCode(200)
  react(@CurrentUser() user: AuthUser, @Param('id') id: string, @Body() dto: ReactDto) {
    return this.posts.react(user, id, dto.type);
  }

  @Post('posts/:id/save')
  @HttpCode(200)
  save(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.posts.toggleSave(user, id);
  }

  @Get('me/saved')
  saved(@CurrentUser() user: AuthUser) {
    return this.posts.saved(user);
  }

  @Public()
  @Get('posts/:id/comments')
  comments(@CurrentUser() user: AuthUser | undefined, @Param('id') id: string) {
    return this.posts.comments(user, id);
  }

  @Post('posts/:id/comments')
  comment(@CurrentUser() user: AuthUser, @Param('id') id: string, @Body() dto: CommentDto) {
    return this.posts.addComment(user, id, dto.body, dto.parentId);
  }

  @Delete('comments/:id')
  deleteComment(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.posts.deleteComment(user, id);
  }

  @Public()
  @Get('profiles/:handle/posts')
  byAuthor(@CurrentUser() user: AuthUser | undefined, @Param('handle') handle: string, @Query('cursor') cursor?: string) {
    return this.posts.byAuthor(user, handle, cursor);
  }
}

@Module({
  imports: [FilesModule],
  controllers: [PostsController],
  providers: [PostsService],
  exports: [PostsService],
})
export class PostsModule {}
