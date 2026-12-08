#ifndef OPTIMIZER_H
#define OPTIMIZER_H

#include "tac.h"

extern StrList g_opt_changes;

TacList optimize(const TacList *input);

#endif
