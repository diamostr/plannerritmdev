//go:build darwin && cgo

#import <Foundation/Foundation.h>
#import <Speech/Speech.h>
#include <string.h>
#include <stdlib.h>

static SFSpeechRecognizer *speechRecognizer = nil;
static SFSpeechRecognitionTask *speechTask = nil;
static NSString *speechText = nil;
static int speechState = 0;
static unsigned long speechGeneration = 0;

static SFSpeechRecognizer *russianRecognizer(void) {
    NSLocale *locale = [[NSLocale alloc] initWithLocaleIdentifier:@"ru-RU"];
    SFSpeechRecognizer *recognizer = [[SFSpeechRecognizer alloc] initWithLocale:locale];
    [locale release];
    return recognizer;
}

int ritmSpeechSupported(void) {
    @autoreleasepool {
        SFSpeechRecognizer *recognizer = russianRecognizer();
        BOOL supported = recognizer != nil && recognizer.supportsOnDeviceRecognition;
        [recognizer release];
        return supported ? 1 : 0;
    }
}
int ritmSpeechStatus(void) {
    return (int)[SFSpeechRecognizer authorizationStatus];
}
void ritmSpeechAsk(void) {
    @autoreleasepool {
        [SFSpeechRecognizer requestAuthorization:^(SFSpeechRecognizerAuthorizationStatus status) { (void)status; }];
    }
}

int ritmSpeechStart(const char *path) {
    @autoreleasepool {
        SFSpeechRecognizer *recognizer = russianRecognizer();
        // Apple honors requiresOnDeviceRecognition only when the recognizer
        // supports it. Recheck on the instance actually used, before audio.
        if (recognizer == nil || !recognizer.supportsOnDeviceRecognition || !recognizer.isAvailable) {
            [recognizer release];
            return 0;
        }
        NSOperationQueue *queue = [[NSOperationQueue alloc] init];
        queue.maxConcurrentOperationCount = 1;
        recognizer.queue = queue;
        [queue release];

        SFSpeechURLRecognitionRequest *request = [[SFSpeechURLRecognitionRequest alloc]
            initWithURL:[NSURL fileURLWithPath:[NSString stringWithUTF8String:path]]];
        request.requiresOnDeviceRecognition = YES;
        request.shouldReportPartialResults = NO;

        unsigned long generation;
        @synchronized([SFSpeechRecognizer class]) {
            if (speechRecognizer != nil) {
                [request release]; [recognizer release];
                return 0;
            }
            speechRecognizer = recognizer;
            speechState = 0;
            generation = ++speechGeneration;
        }
        SFSpeechRecognitionTask *task = [[recognizer recognitionTaskWithRequest:request
            resultHandler:^(SFSpeechRecognitionResult *result, NSError *error) {
                @synchronized([SFSpeechRecognizer class]) {
                    if (generation != speechGeneration) return;
                    if (result != nil && result.isFinal) {
                        [speechText release];
                        speechText = [result.bestTranscription.formattedString copy];
                        speechState = 1;
                    } else if (error != nil) {
                        speechState = -1;
                    }
                }
            }] retain];
        [request release];
        @synchronized([SFSpeechRecognizer class]) {
            speechTask = task;
            if (task == nil) speechState = -1;
        }
        return 1;
    }
}

int ritmSpeechPoll(char **result) {
    @autoreleasepool {
        @synchronized([SFSpeechRecognizer class]) {
            *result = NULL;
            if (speechState == 1 && speechText != nil) {
                const char *text = speechText.UTF8String;
                if (text != NULL) *result = strdup(text);
            }
            return speechState;
        }
    }
}
void ritmSpeechCancel(void) {
    @autoreleasepool {
        SFSpeechRecognitionTask *task;
        SFSpeechRecognizer *recognizer;
        @synchronized([SFSpeechRecognizer class]) {
            ++speechGeneration;
            task = speechTask;
            recognizer = speechRecognizer;
            speechTask = nil;
            speechRecognizer = nil;
            [speechText release];
            speechText = nil;
            speechState = 0;
        }
        // Cancel outside the monitor so a final callback cannot deadlock.
        [task cancel];
        [task release];
        [recognizer release];
    }
}
