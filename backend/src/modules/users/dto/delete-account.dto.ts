import { ApiProperty } from '@nestjs/swagger';
import { Equals } from 'class-validator';

/**
 * Body for DELETE /users/me (D-078).
 *
 * The literal word is a guard against a mis-fired request, not a password:
 * the caller is already authenticated. A client has to mean it.
 */
export class DeleteAccountDto {
  @ApiProperty({
    example: 'DELETE',
    description: 'Must be exactly the word DELETE.',
  })
  @Equals('DELETE', { message: 'confirm must be exactly DELETE' })
  confirm!: string;
}
