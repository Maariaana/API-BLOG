import { BadRequestException, ConflictException, Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { Prisma } from '@prisma/client';

@Injectable()
export class UsersService {
  constructor(private prisma: PrismaService) {}

  findAll() {
    return this.prisma.user.findMany({
      include: {
        author: true,
        favorites: {
          include: { post: true },
        },
      },
    });
  }

  findOne(id: number) {
    return this.prisma.user.findUnique({
      where: { id },
      include: {
        author: true,
        favorites: {
          include: { post: true },
        },
      },
    });
  }

  async create(data: { name: string; email: string; bio?: string }) {
    const existingUser = await this.prisma.user.findUnique({
      where: { email: data.email },
    });
    if (existingUser) {
      throw new Error('Este email já está em uso por outro usuário.');
    }

    const user = await this.prisma.user.create({
      data: {
        name: data.name,
        email: data.email,
      },
    });

    if (data.bio) {
      await this.prisma.author.create({
        data: { userId: user.id, bio: data.bio },
      });
    }

    return user;
  }

  async update(
    id: number | string,
    data: { name?: string; email?: string; bio?: string },
  ) {
    const parsedId = Number(id);
    if (!Number.isInteger(parsedId)) {
      throw new BadRequestException('Invalid id parameter');
    }

    const { bio, email, name } = data;
    const userData: Prisma.UserUpdateInput = {};

    if (name) userData.name = name;

    if (email) {
      const existingUser = await this.prisma.user.findUnique({
        where: { email },
      });
      if (existingUser && existingUser.id !== parsedId) {
        throw new ConflictException('Este email já está em uso por outro usuário.');
      }
      userData.email = email;
    }

    try {
      const user = await this.prisma.user.update({
        where: { id: parsedId },
        data: userData,
      });

      if (bio) {
        const author = await this.prisma.author.findUnique({
          where: { userId: parsedId },
        });

        if (author) {
          await this.prisma.author.update({
            where: { userId: parsedId },
            data: { bio },
          });
        } else {
          await this.prisma.author.create({
            data: { userId: parsedId, bio },
          });
        }
      }

      return user;
    } catch (err: any) {
      if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') {
        throw new ConflictException('Constraint violation: email já em uso.');
      }
      throw err;
    }
  }

  async addFavorite(userId: number, postId: number) {
    return this.prisma.favorite.create({
      data: { userId, postId },
    });
  }

  async getFavorites(userId: number) {
    return this.prisma.favorite.findMany({
      where: { userId },
      include: { post: true },
    });
  }
}
