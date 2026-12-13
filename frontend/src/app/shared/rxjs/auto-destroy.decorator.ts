import { Subject } from 'rxjs';

const usedKeyInPrototype = Symbol('AutoDestroyTargeted');

/** Class needs to implement and call this function. */
export const AutoDestroyFunction = 'ngOnDestroy';

/** Global settings. */
export const AutoDestroyGlobal = {
  logEveryDestroy: false,
  logWarningOnInvalidTarget: true,
};

function logOnDestroy(message?: any, ...optionalParams: any[]): void {
  if (AutoDestroyGlobal.logEveryDestroy) {
    console.log(message, ...optionalParams);
  }
}

const logKeyType = (key: string) => (typ: string) => logOnDestroy(`AutoDestroy: ... ${key}: ${typ}`);

function cleanUp(instance: any, prototype: any): void {
  if (!prototype || prototype === Object.prototype) {
    return;
  }

  prototype[usedKeyInPrototype]?.forEach((key: any) => {
    try {
      const logType = logKeyType(key);
      const val = instance[key];
      if (val instanceof Subject) {
        // !!! AR: sadly can't remember why this was needed, let's comment out but keep the code just in case
        // if (val instanceof AnonymousSubject) {
        //   throw new Error(`AutoDestroy: invalid target.`);
        // }
        logType('Subject');
        try {
          val.complete();
        } catch {
          // ignore if already closed
        }
      } else if (typeof val === 'object' && typeof val?.unsubscribe === 'function') {
        logType('SubscriptionLike');
        val.unsubscribe();
      } else {
        throw new Error(`AutoDestroy: invalid target.`);
      }
    } catch {
      if (AutoDestroyGlobal.logWarningOnInvalidTarget) {
        console.warn(`AutoDestroy: invalid target '${key}' on...`, instance);
      }
    }
  });

  cleanUp(instance, Object.getPrototypeOf(prototype));
}

/**
 *  Decorator for `Subject`, `SubscriptionLike` types to be completed/unsubscribed on clean-up.
 *  Target prototype will monkey-patch or create `ngOnDestroy() { }` function.
 */
export function AutoDestroy() {
  return (prototype: any, field: string): void => {
    if (!prototype[usedKeyInPrototype]) {
      prototype[usedKeyInPrototype] = [];

      const destroyOld = prototype[AutoDestroyFunction];
      prototype[AutoDestroyFunction] = function (): void {
        logOnDestroy(`AutoDestroy: cleaning...`, this);

        if (destroyOld) {
          destroyOld.apply(this);
        }

        cleanUp(this, Object.getPrototypeOf(this));

        logOnDestroy(`AutoDestroy: done cleaning...`, this);
      };
    }

    if (!!field && !prototype[usedKeyInPrototype].includes(field)) {
      prototype[usedKeyInPrototype].push(field);
    }
  };
}
