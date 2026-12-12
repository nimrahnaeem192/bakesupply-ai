-- CreateExtension
CREATE EXTENSION IF NOT EXISTS "vector";

-- Note: Prisma `prisma migrate dev` or `prisma db push` will manage full DDL from prisma/schema.prisma.
-- This initial migration ensures pgvector is enabled and creates the vector similarity index once tables exist.
