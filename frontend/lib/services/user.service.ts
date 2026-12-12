import { Api } from "@/lib/api";
import { ApiResponse } from "@/types/api.types";
import {
  GoogleLoginDto,
  UpdateProfileDto,
  UserResponseDto,
} from "@/types/user.types";

export class UserService {
  public async googleLogin(dto: GoogleLoginDto): Promise<ApiResponse<UserResponseDto>> {
    return Api.post<UserResponseDto>("/users/google-login", dto);
  }

  public async getMe(idToken: string): Promise<ApiResponse<UserResponseDto>> {
    return Api.get<UserResponseDto>("/users/me", undefined, {
      headers: {
        Authorization: `Bearer ${idToken}`,
      },
    });
  }

  public async updateProfile(
    dto: UpdateProfileDto,
    idToken: string
  ): Promise<ApiResponse<UserResponseDto>> {
    return Api.patch<UserResponseDto>("/users/me", dto, {
      headers: {
        Authorization: `Bearer ${idToken}`,
      },
    });
  }

  public async getPublicProfile(userId: string): Promise<ApiResponse<UserResponseDto>> {
    return Api.get<UserResponseDto>(`/users/${encodeURIComponent(userId)}/public`);
  }
}

export const userService = new UserService();
