CC      = gcc
CFLAGS  = -std=c11 -O2 -Wall -Wno-unused-function -Isrc -Ibuild
BUILD   = build

ifeq ($(OS),Windows_NT)
    FLEX   = win_flex
    BISON  = win_bison
    TARGET = hexc.exe
    LINK   = $(CC) -o $(TARGET) $(OBJS) -static
    CLEAN  = if exist $(BUILD) rmdir /s /q $(BUILD) & if exist $(TARGET) del /q $(TARGET)
else
    FLEX   = flex
    BISON  = bison
    TARGET = hexc
    CFLAGS += -D_POSIX_C_SOURCE=200809L
    LINK   = $(CC) -o $(TARGET) $(OBJS) -static || $(CC) -o $(TARGET) $(OBJS)
    CLEAN  = rm -rf $(BUILD) $(TARGET)
endif

SRCS = main.c common.c tokens.c json.c ast.c symtab.c semantic.c tac.c optimizer.c codegen.c
OBJS = $(addprefix $(BUILD)/,$(SRCS:.c=.o)) $(BUILD)/parser.tab.o $(BUILD)/lex.yy.o
HDRS = $(wildcard src/*.h) $(BUILD)/parser.tab.h

all: $(TARGET)

$(TARGET): $(OBJS)
	$(LINK)

$(BUILD)/parser.tab.c $(BUILD)/parser.tab.h: src/parser.y | $(BUILD)
	$(BISON) -d -o $(BUILD)/parser.tab.c src/parser.y

$(BUILD)/lex.yy.c: src/lexer.l $(BUILD)/parser.tab.h | $(BUILD)
	$(FLEX) -o $(BUILD)/lex.yy.c src/lexer.l

$(BUILD)/%.o: src/%.c $(HDRS) | $(BUILD)
	$(CC) $(CFLAGS) -c $< -o $@

$(BUILD)/parser.tab.o: $(BUILD)/parser.tab.c $(HDRS)
	$(CC) $(CFLAGS) -c $< -o $@

$(BUILD)/lex.yy.o: $(BUILD)/lex.yy.c $(HDRS)
	$(CC) $(CFLAGS) -Wno-unused-function -c $< -o $@

$(BUILD):
	mkdir $(BUILD)

clean:
	$(CLEAN)

.PHONY: all clean
