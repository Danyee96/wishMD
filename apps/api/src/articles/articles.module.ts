import {
  Body,
  Controller,
  ForbiddenException,
  Get,
  Injectable,
  Module,
  NotFoundException,
  Param,
  Patch,
  Post,
} from '@nestjs/common';
import { IsIn, IsOptional, IsString, Length, MaxLength } from 'class-validator';
import { and, desc, eq } from 'drizzle-orm';
import { AuthUser, CurrentUser, Public, VerifiedHcp } from '../common/auth.decorators';
import { slugify } from '../common/util';
import { Db, InjectDb } from '../db/db.module';
import { articles, users } from '../db/schema';

class ArticleDto {
  @IsString() @Length(5, 160) title: string;
  @IsOptional() @IsString() @MaxLength(300) summary?: string;
  @IsString() @Length(50, 40000) body: string;
  @IsOptional() @IsIn(['en', 'ur']) lang?: 'en' | 'ur';
}

/** Health articles: written by verified professionals, reviewed by WishMD before going public. */
@Injectable()
export class ArticlesService {
  constructor(@InjectDb() private readonly db: Db) {}

  published() {
    return this.db
      .select({
        id: articles.id,
        slug: articles.slug,
        title: articles.title,
        summary: articles.summary,
        lang: articles.lang,
        publishedAt: articles.publishedAt,
        authorName: users.name,
      })
      .from(articles)
      .innerJoin(users, eq(users.id, articles.authorId))
      .where(eq(articles.status, 'PUBLISHED'))
      .orderBy(desc(articles.publishedAt))
      .limit(60);
  }

  async bySlug(slug: string) {
    const [row] = await this.db
      .select({
        id: articles.id,
        slug: articles.slug,
        title: articles.title,
        summary: articles.summary,
        body: articles.body,
        lang: articles.lang,
        publishedAt: articles.publishedAt,
        authorName: users.name,
        authorId: users.id,
      })
      .from(articles)
      .innerJoin(users, eq(users.id, articles.authorId))
      .where(and(eq(articles.slug, slug), eq(articles.status, 'PUBLISHED')));
    if (!row) throw new NotFoundException();
    return row;
  }

  mine(userId: string) {
    return this.db.select().from(articles).where(eq(articles.authorId, userId)).orderBy(desc(articles.updatedAt));
  }

  async create(user: AuthUser, dto: ArticleDto) {
    const base = slugify(dto.title) || 'article';
    let slug = base;
    for (let i = 2; await this.db.query.articles.findFirst({ where: eq(articles.slug, slug) }); i++) slug = `${base}-${i}`;
    const [row] = await this.db
      .insert(articles)
      .values({ ...dto, slug, authorId: user.id, status: 'IN_REVIEW' })
      .returning();
    return row;
  }

  async update(user: AuthUser, id: string, dto: Partial<ArticleDto>) {
    const row = await this.db.query.articles.findFirst({ where: eq(articles.id, id) });
    if (!row) throw new NotFoundException();
    if (row.authorId !== user.id) throw new ForbiddenException();
    // any edit sends the article back to review
    const [updated] = await this.db
      .update(articles)
      .set({ ...dto, status: 'IN_REVIEW' })
      .where(eq(articles.id, id))
      .returning();
    return updated;
  }
}

@Controller('articles')
export class ArticlesController {
  constructor(private readonly service: ArticlesService) {}

  @Public()
  @Get()
  list() {
    return this.service.published();
  }

  @VerifiedHcp()
  @Get('mine/all')
  mine(@CurrentUser() user: AuthUser) {
    return this.service.mine(user.id);
  }

  @Public()
  @Get(':slug')
  one(@Param('slug') slug: string) {
    return this.service.bySlug(slug);
  }

  @VerifiedHcp()
  @Post()
  create(@CurrentUser() user: AuthUser, @Body() dto: ArticleDto) {
    return this.service.create(user, dto);
  }

  @VerifiedHcp()
  @Patch(':id')
  update(@CurrentUser() user: AuthUser, @Param('id') id: string, @Body() dto: ArticleDto) {
    return this.service.update(user, id, dto);
  }
}

@Module({
  controllers: [ArticlesController],
  providers: [ArticlesService],
})
export class ArticlesModule {}
