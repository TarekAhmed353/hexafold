#ifndef JSON_H
#define JSON_H

void json_begin_object(void);
void json_end_object(void);
void json_begin_array(void);
void json_end_array(void);
void json_key(const char *key);
void json_string(const char *value);
void json_int(long value);
void json_bool(int value);
void json_null(void);

void json_kv_string(const char *key, const char *value);
void json_kv_int(const char *key, long value);
void json_kv_bool(const char *key, int value);

void json_flush(void);

#endif
