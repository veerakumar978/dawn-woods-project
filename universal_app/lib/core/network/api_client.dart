import 'dart:async';
import 'package:dio/dio.dart';
import 'package:flutter/foundation.dart';
import 'api_exception.dart';
import 'token_storage.dart';

String resolveApiBaseUrl() {
  const configured = String.fromEnvironment('API_BASE_URL');
  if (configured.trim().isNotEmpty) {
    final trimmed = configured.trim().replaceAll(RegExp(r'/$'), '');
    return trimmed.endsWith('/api/v1') ? trimmed : '$trimmed/api/v1';
  }
  if (kIsWeb) return 'http://localhost:3000/api/v1';
  if (defaultTargetPlatform == TargetPlatform.android) {
    return 'http://10.0.2.2:3000/api/v1';
  }
  return 'http://localhost:3000/api/v1';
}

class ApiClient {
  final Dio dio;
  final TokenStorage tokenStorage;
  final VoidCallback? onSessionExpired;
  Future<bool>? _refreshFuture;

  ApiClient({
    required this.tokenStorage,
    this.onSessionExpired,
    String? baseUrl,
  }) : dio = Dio(
          BaseOptions(
            baseUrl: baseUrl ?? resolveApiBaseUrl(),
            connectTimeout: const Duration(seconds: 10),
            receiveTimeout: const Duration(seconds: 15),
            sendTimeout: const Duration(seconds: 15),
            headers: const {'Accept': 'application/json'},
          ),
        ) {
    dio.interceptors.add(
      InterceptorsWrapper(
        onRequest: (options, handler) async {
          if (options.extra['skipAuth'] != true) {
            final token = await tokenStorage.readAccessToken();
            if (token != null && token.isNotEmpty) {
              options.headers['Authorization'] = 'Bearer $token';
            }
          }
          handler.next(options);
        },
        onError: (error, handler) async {
          final status = error.response?.statusCode;
          final skipRefresh = error.requestOptions.extra['skipAuth'] == true ||
              error.requestOptions.extra['retried'] == true;

          if (status == 401 && !skipRefresh) {
            final refreshed = await _refreshAccessToken();
            if (refreshed) {
              final token = await tokenStorage.readAccessToken();
              error.requestOptions.headers['Authorization'] = 'Bearer $token';
              error.requestOptions.extra['retried'] = true;
              try {
                final retried = await dio.fetch<dynamic>(error.requestOptions);
                return handler.resolve(retried);
              } catch (e) {
                return handler.next(error);
              }
            }
            onSessionExpired?.call();
          }
          handler.next(error);
        },
      ),
    );
  }

  Future<bool> _refreshAccessToken() {
    _refreshFuture ??= _performRefresh().whenComplete(() {
      _refreshFuture = null;
    });
    return _refreshFuture!;
  }

  Future<bool> _performRefresh() async {
    final refreshToken = await tokenStorage.readRefreshToken();
    if (refreshToken == null || refreshToken.isEmpty) return false;
    try {
      final response = await dio.post<Map<String, dynamic>>(
        '/auth/refresh',
        data: {'refreshToken': refreshToken},
        options: Options(extra: {'skipAuth': true}),
      );
      final data = response.data?['data'] as Map<String, dynamic>?;
      final tokens = data?['tokens'] as Map<String, dynamic>?;
      final user = data?['user'] as Map<String, dynamic>?;
      if (tokens == null) return false;
      await tokenStorage.saveTokens(
        accessToken: tokens['accessToken'] as String,
        refreshToken: tokens['refreshToken'] as String,
        role: user?['role'] as String?,
      );
      return true;
    } catch (_) {
      await tokenStorage.clear();
      return false;
    }
  }

  Map<String, dynamic> _extractData(Response<dynamic> res) {
    final body = res.data;
    if (body is Map<String, dynamic> && body['data'] is Map<String, dynamic>) {
      return body['data'] as Map<String, dynamic>;
    }
    if (body is Map<String, dynamic>) return body;
    return <String, dynamic>{};
  }

  ApiException _mapError(DioException e) {
    final body = e.response?.data;
    if (body is Map<String, dynamic> && body['error'] is Map<String, dynamic>) {
      final err = body['error'] as Map<String, dynamic>;
      return ApiException(
        err['code']?.toString() ?? 'API_ERROR',
        err['message']?.toString() ?? 'Request failed.',
        statusCode: e.response?.statusCode,
      );
    }
    if (e.type == DioExceptionType.connectionTimeout ||
        e.type == DioExceptionType.receiveTimeout ||
        e.type == DioExceptionType.connectionError) {
      return ApiException(
        'NETWORK_ERROR',
        'Cannot reach Dawn Woods server (${dio.options.baseUrl}). Check your server and network.',
      );
    }
    return ApiException(
      'REQUEST_FAILED',
      e.message ?? 'Something went wrong.',
      statusCode: e.response?.statusCode,
    );
  }

  Future<Map<String, dynamic>> get(
    String path, {
    Map<String, dynamic>? query,
    bool skipAuth = false,
  }) async {
    try {
      final res = await dio.get<dynamic>(
        path,
        queryParameters: query,
        options: Options(extra: {'skipAuth': skipAuth}),
      );
      return _extractData(res);
    } on DioException catch (e) {
      throw _mapError(e);
    }
  }

  Future<Map<String, dynamic>> post(
    String path, {
    Object? data,
    bool skipAuth = false,
  }) async {
    try {
      final res = await dio.post<dynamic>(
        path,
        data: data,
        options: Options(extra: {'skipAuth': skipAuth}),
      );
      return _extractData(res);
    } on DioException catch (e) {
      throw _mapError(e);
    }
  }

  Future<Map<String, dynamic>> put(
    String path, {
    Object? data,
  }) async {
    try {
      final res = await dio.put<dynamic>(path, data: data);
      return _extractData(res);
    } on DioException catch (e) {
      throw _mapError(e);
    }
  }

  Future<Map<String, dynamic>> patch(
    String path, {
    Object? data,
  }) async {
    try {
      final res = await dio.patch<dynamic>(path, data: data);
      return _extractData(res);
    } on DioException catch (e) {
      throw _mapError(e);
    }
  }

  Future<void> delete(String path) async {
    try {
      await dio.delete<dynamic>(path);
    } on DioException catch (e) {
      throw _mapError(e);
    }
  }
}
